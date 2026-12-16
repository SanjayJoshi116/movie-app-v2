"""rotate-rec-sections: a section keeps up to SECTION_RESERVE candidates after
the 12 it shows first, reserving only those 12; no title is served twice; a
removed title's place is filled from the section's own tail. TMDB is mocked."""
from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth.models import User
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APITestCase

from userdata import recommendations
from userdata.metadata_backfill import BackfillResult
from userdata.models import (
    DismissedRecommendation, TMDBMediaCache, UserRecommendationCache, WatchedEntry, WatchlistEntry,
)
from userdata.recommendations import SECTION_LIMIT, SECTION_RESERVE, _add_or_merge_section
from userdata.tmdb_client import STATIC_GENRE_NAMES

FOR_YOU = "/api/recommendations/for-you/"
PERSONALIZED = "/api/recommendations/personalized/"


def _item(i, media_type="movie"):
    return {"id": i, "type": media_type, "title": f"T{i}", "posterPath": None, "voteAverage": 7}


def _section(key, ids, label=None):
    return {"key": key, "label": label or key, "items": [_item(i) for i in ids]}


def _ids(section):
    return [i["id"] for i in section["items"]]


class ComputeTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="rot", password="Xk9#mQ2vTz8p")
        self.discover_calls = 0

        # 60 titles per type for every genre query.
        def discover(media_type, with_genres, page=1, extra=None):
            self.discover_calls += 1
            base = 1000 if media_type == "movie" else 2000
            return [{"id": base + n, "title": "d", "name": "d", "vote_average": 7, "popularity": 60 - n,
                     "genre_ids": [], "media_type": media_type} for n in range(60)]

        for p in (
            patch.object(recommendations.tmdb_client, "discover", side_effect=discover),
            patch.object(recommendations.tmdb_client, "_get", return_value={"results": [], "cast": []}),
            patch.object(recommendations.tmdb_client, "cached_genre_names", return_value=dict(STATIC_GENRE_NAMES)),
            patch.object(recommendations, "backfill_entries", return_value=BackfillResult()),
        ):
            p.start()
            self.addCleanup(p.stop)
        for i in (1, 2, 3):
            WatchedEntry.objects.create(user=self.user, media_id=i, media_type="movie", title=f"S{i}",
                                        genre_ids=[18], watched_at=timezone.now() - timedelta(days=i))
            TMDBMediaCache.objects.create(media_id=i, media_type="movie", genre_ids=[18], top_cast=[])

    def test_sections_keep_a_tail_and_reserve_only_their_heads(self):
        sections = recommendations._compute_for_you(self.user)
        genre = next(s for s in sections if s["key"] == "genre-18")
        self.assertEqual(len(genre["items"]), SECTION_LIMIT + SECTION_RESERVE)
        heads = [(i["id"], i["type"]) for s in sections for i in s["items"][:SECTION_LIMIT]]
        self.assertEqual(len(heads), len(set(heads)))

    def test_tails_cost_no_extra_tmdb_calls(self):
        with patch.object(recommendations, "SECTION_RESERVE", 0):
            recommendations._compute_for_you(self.user)
        without_tails = self.discover_calls
        self.discover_calls = 0
        recommendations._compute_for_you(self.user)
        self.assertEqual(self.discover_calls, without_tails)

    def test_clusters_keep_a_tail(self):
        sections = recommendations._compute_personalized(self.user)
        self.assertTrue(sections)
        self.assertGreater(len(sections[0]["items"]), SECTION_LIMIT)
        self.assertLessEqual(len(sections[0]["items"]), SECTION_LIMIT + SECTION_RESERVE)


class MergeTests(TestCase):
    def test_merge_fills_the_head_first_then_the_tail(self):
        sections = []
        first = _add_or_merge_section(sections, _section("a", range(1, 11), "Same"))
        self.assertEqual([i["id"] for i in first], list(range(1, 11)))
        added = _add_or_merge_section(sections, _section("b", range(5, 20), "Same"))
        # 5-10 are already there; 11 and 12 fill the head, 13-19 go to the tail.
        self.assertEqual([i["id"] for i in added], [11, 12])
        self.assertEqual(_ids(sections[0]), list(range(1, 20)))

    def test_merge_keeps_the_existing_tail_after_the_new_head_items(self):
        sections = [_section("a", [*list(range(1, 13)), 50], "Same")]  # full head, tail [50]
        added = _add_or_merge_section(sections, _section("b", [60, 61], "Same"))
        self.assertEqual(added, [])
        self.assertEqual(_ids(sections[0])[SECTION_LIMIT:], [50, 60, 61])

    def test_a_section_is_cut_at_head_plus_reserve(self):
        sections = []
        shown = _add_or_merge_section(sections, _section("a", range(100)))
        self.assertEqual(len(shown), SECTION_LIMIT)
        self.assertEqual(len(sections[0]["items"]), SECTION_LIMIT + SECTION_RESERVE)


class ServeTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="srv", password="Xk9#mQ2vTz8p")
        self.client.force_authenticate(self.user)
        WatchedEntry.objects.create(user=self.user, media_id=99_999, media_type="movie", title="Seed")

    def _store(self, for_you, personalized=()):
        UserRecommendationCache.objects.create(
            user=self.user, for_you_json=list(for_you), personalized_json=list(personalized),
        )

    def test_a_tail_title_shown_in_another_head_is_dropped(self):
        self._store([
            _section("a", [*list(range(1, 13)), 20, 21]),
            _section("b", [*list(range(20, 32)), 1, 40]),
        ])
        a, b = self.client.get(FOR_YOU).data["sections"]
        self.assertEqual(_ids(a), list(range(1, 13)))  # 20 and 21 are b's head
        self.assertEqual(_ids(b), [*list(range(20, 32)), 40])  # 1 is a's head

    def test_a_tail_title_goes_to_the_first_tail_holding_it(self):
        self._store([
            _section("a", [*list(range(1, 13)), 50]),
            _section("b", [*list(range(20, 32)), 50]),
        ])
        a, b = self.client.get(FOR_YOU).data["sections"]
        self.assertIn(50, _ids(a))
        self.assertNotIn(50, _ids(b))

    def test_personalized_heads_keep_titles_out_of_for_you(self):
        self._store(
            [_section("a", [*list(range(1, 13)), 70])],
            personalized=[_section("cluster-0", list(range(60, 72)))],
        )
        (a,) = self.client.get(FOR_YOU).data["sections"]
        self.assertNotIn(70, _ids(a))
        # The personalized answer itself is served as stored.
        (cluster,) = self.client.get(PERSONALIZED).data["sections"]
        self.assertEqual(_ids(cluster), list(range(60, 72)))

    def test_for_you_heads_keep_titles_out_of_personalized_tails(self):
        self._store(
            [_section("because-movie-1", list(range(1, 13)))],
            personalized=[_section("cluster-0", [*list(range(60, 72)), 3, 80])],
        )
        (cluster,) = self.client.get(PERSONALIZED).data["sections"]
        self.assertEqual(_ids(cluster), [*list(range(60, 72)), 80])  # 3 is shown in For You's head
        (because,) = self.client.get(FOR_YOU).data["sections"]
        self.assertEqual(_ids(because), list(range(1, 13)))

    def test_a_removed_title_is_replaced_from_the_tail(self):
        self._store([_section("a", range(1, 20))])
        DismissedRecommendation.objects.create(user=self.user, media_id=3, media_type="movie")
        WatchlistEntry.objects.create(user=self.user, media_id=5, media_type="movie", title="W")
        (a,) = self.client.get(FOR_YOU).data["sections"]
        head = _ids(a)[:SECTION_LIMIT]
        self.assertEqual(head, [1, 2, 4, *list(range(6, 15))])

    def test_a_legacy_twelve_item_row_is_served_unchanged(self):
        stored = [_section("a", range(1, 13)), _section("b", range(20, 32))]
        self._store(stored)
        self.assertEqual(self.client.get(FOR_YOU).data["sections"], stored)
