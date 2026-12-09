"""taste-seed: titles rated above 4 but never marked watched seed For You
and the taste clusters, beside watched titles. TMDB is mocked."""
from datetime import timedelta
from unittest.mock import patch

from django.utils import timezone

from userdata import recommendations
from userdata.models import RatingEntry, TMDBMediaCache, WatchedEntry

from .test_rec_sections_b5 import _Base, _keys, _record


class _RatedBase(_Base):
    def rate(self, media_id, rating, genre_ids=(18,), title=None, media_type="movie", cached=True, top_cast=None):
        RatingEntry.objects.create(
            user=self.user, media_id=media_id, media_type=media_type,
            title=f"R{media_id}" if title is None else title, user_rating=rating,
            rated_at=timezone.now() - timedelta(days=media_id),
        )
        if cached:
            TMDBMediaCache.objects.create(media_id=media_id, media_type=media_type,
                                          genre_ids=list(genre_ids), top_cast=top_cast or [])


class ForYouTests(_RatedBase):
    def test_ratings_alone_build_sections_and_are_never_shown(self):
        for i, score in ((1, 8), (2, 9), (3, 10)):
            self.rate(i, score)
        self.get_answers["/movie/3/similar"] = {"results": [_record(4001, "movie"), _record(1, "movie")]}
        sections = recommendations._compute_for_you(self.user)
        labels = {s["key"]: s["label"] for s in sections}

        self.assertEqual(labels["because-movie-3"], "Because you rated R3")
        self.assertIn("genre-18", labels)
        shown = {k for s in sections for k in _keys(s)}
        self.assertFalse(shown & {(1, "movie"), (2, "movie"), (3, "movie")})

    def test_low_ratings_alone_build_nothing(self):
        self.rate(1, 2)
        self.rate(2, 3)
        self.assertEqual(recommendations._compute_for_you(self.user), [])

    def test_watched_and_rated_is_one_watched_seed(self):
        self.watch(1, [18], rating=9)
        self.get_answers["/movie/1/similar"] = {"results": [_record(4001, "movie")]}
        seeds, _, _ = recommendations._seeds(self.user)
        self.assertEqual([(s.media_id, s.watched) for s in seeds], [(1, True)])
        labels = {s["key"]: s["label"] for s in recommendations._compute_for_you(self.user)}
        self.assertEqual(labels["because-movie-1"], "Because you watched T1")

    def test_rated_seed_counts_toward_loved_genres(self):
        self.rate(1, 9, genre_ids=(35,))
        self.rate(2, 8, genre_ids=(35,))
        keys = {s["key"] for s in recommendations._compute_for_you(self.user)}
        self.assertIn("loved", keys)

    def test_blank_rated_title_is_named_untitled(self):
        self.rate(550, 9, title=" ")
        self.get_answers["/movie/550/similar"] = {"results": [_record(4001, "movie")]}
        labels = {s["key"]: s["label"] for s in recommendations._compute_for_you(self.user)}
        self.assertEqual(labels["because-movie-550"], "Because you rated Untitled (#550)")


class PersonalizedTests(_RatedBase):
    def test_four_rated_titles_with_genres_build_taste_sections(self):
        for i, genres in ((1, (18,)), (2, (18,)), (3, (35,)), (4, (35,))):
            self.rate(i, 8, genre_ids=genres)
        self.assertTrue(recommendations._compute_personalized(self.user))

    def test_rated_titles_without_cached_genres_dont_count(self):
        self.rate(1, 8)
        self.rate(2, 8)
        self.rate(3, 8, genre_ids=())
        with patch.object(recommendations.tmdb_client, "get_details_with_cast",
                          return_value={"genre_ids": [], "top_cast": []}):
            self.assertEqual(recommendations._compute_personalized(self.user), [])

    def test_watched_and_rated_only_titles_reach_the_minimum_together(self):
        self.watch(1, [18])
        self.watch(2, [35], rating=9)
        self.rate(3, 8, genre_ids=(18,))
        self.assertTrue(recommendations._compute_personalized(self.user))


class FillBudgetTests(_RatedBase):
    def test_cap_spans_watched_and_rated_seeds_newest_first(self):
        now = timezone.now()
        WatchedEntry.objects.bulk_create([
            WatchedEntry(user=self.user, media_id=i, media_type="movie", title=f"M{i}",
                         watched_at=now - timedelta(minutes=2 * i), genre_ids=[18])
            for i in range(1, 151)
        ])
        RatingEntry.objects.bulk_create([
            RatingEntry(user=self.user, media_id=i, media_type="movie", title=f"R{i}", user_rating=8,
                        rated_at=now - timedelta(minutes=2 * (i - 1000) + 1))
            for i in range(1001, 1151)
        ])
        seeds, _, _ = recommendations._seeds(self.user)
        health = recommendations.FetchHealth()
        with patch.object(recommendations.tmdb_client, "get_details_with_cast",
                          return_value={"genre_ids": [18], "top_cast": []}) as get:
            recommendations._fill_media_cache(seeds, health)
        fetched = {c.args[0] for c in get.call_args_list}
        self.assertEqual(len(fetched), recommendations.MAX_FILL_PER_RUN)
        # The newest 100 of each, interleaved by time.
        self.assertEqual(fetched, set(range(1, 101)) | set(range(1001, 1101)))
        self.assertFalse(health.failed)
