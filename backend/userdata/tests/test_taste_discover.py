"""taste-discover-sections: hidden gems, short movies and blind spots ask TMDB's
discover in the user's own top genre. TMDB is mocked."""
import itertools
import threading
from datetime import timedelta
from unittest.mock import patch

import requests
from django.contrib.auth.models import User
from django.test import TestCase
from django.utils import timezone

from userdata import recommendations
from userdata.metadata_backfill import BackfillResult
from userdata.models import TMDBMediaCache, WatchedEntry
from userdata.tmdb_client import STATIC_GENRE_NAMES

DRAMA, HORROR, COMEDY = 18, 27, 35


class _Base(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="taste", password="Xk9#mQ2vTz8p")
        self.calls = []  # (media_type, with_genres, extra)
        self.empty = set()  # (media_type, with_genres) pairs that answer nothing
        self.fail = False
        lock = threading.Lock()
        ids = itertools.count(500_000)

        def discover(media_type, with_genres, page=1, extra=None):
            with lock:
                self.calls.append((media_type, with_genres, dict(extra or {})))
                if self.fail:
                    raise requests.ConnectionError("down")
                if (media_type, with_genres) in self.empty:
                    return []
                n = [next(ids) for _ in range(20)]
            return [{"id": i, "title": f"{media_type} {i}", "name": f"{media_type} {i}", "vote_average": 7,
                     "popularity": 10, "genre_ids": []} for i in n]

        for p in (
            patch.object(recommendations.tmdb_client, "discover", side_effect=discover),
            patch.object(recommendations.tmdb_client, "_get", return_value={"results": [], "cast": []}),
            patch.object(recommendations.tmdb_client, "cached_genre_names", return_value=dict(STATIC_GENRE_NAMES)),
            patch.object(recommendations, "backfill_entries", return_value=BackfillResult()),
        ):
            p.start()
            self.addCleanup(p.stop)

    def watch(self, media_id, genre_ids, media_type="movie", year=2000, language="en"):
        WatchedEntry.objects.create(
            user=self.user, media_id=media_id, media_type=media_type, title=f"T{media_id}",
            genre_ids=genre_ids, release_year=year, original_language=language,
            watched_at=timezone.now() - timedelta(days=media_id),
        )
        TMDBMediaCache.objects.create(media_id=media_id, media_type=media_type, genre_ids=genre_ids, top_cast=[])

    def sections(self):
        return {s["key"]: s for s in recommendations._compute_for_you(self.user)}

    def calls_with(self, key):
        return [c for c in self.calls if key in c[2]]


class HiddenGemsTests(_Base):
    def test_gems_ask_each_type_in_the_top_genre_with_the_vote_window(self):
        for i in range(1, 4):
            self.watch(i, [DRAMA])
        sections = self.sections()
        gems = [c for c in self.calls if c[2].get("vote_count.lte") == 1500]
        self.assertEqual({(c[0], c[1]) for c in gems}, {("movie", "18"), ("tv", "18")})
        for _, _, extra in gems:
            self.assertEqual(extra, recommendations.GEMS_PARAMS)
        self.assertEqual(sections["hidden-gems"]["label"], "Hidden gems for you")

    def test_movie_only_top_genre_uses_the_next_genre_for_tv(self):
        for i in range(1, 4):
            self.watch(i, [HORROR])
        self.watch(4, [COMEDY])
        self.sections()
        gems = {(c[0], c[1]) for c in self.calls if c[2].get("vote_count.lte") == 1500}
        self.assertEqual(gems, {("movie", "27"), ("tv", "35")})

    def test_an_empty_scoped_answer_falls_back_to_no_genre(self):
        for i in range(1, 4):
            self.watch(i, [DRAMA])
        self.empty.add(("tv", "18"))
        sections = self.sections()
        gems = [(c[0], c[1]) for c in self.calls if c[2].get("vote_count.lte") == 1500]
        self.assertIn(("tv", None), gems)
        self.assertNotIn(("movie", None), gems)
        self.assertEqual({i["type"] for i in sections["hidden-gems"]["items"]}, {"movie", "tv"})


class ShortMoviesTests(_Base):
    def test_short_movies_in_the_top_movie_genre(self):
        for i in range(1, 4):
            self.watch(i, [DRAMA])
        sections = self.sections()
        short = self.calls_with("with_runtime.lte")
        self.assertEqual(short, [("movie", "18", recommendations.SHORT_MOVIE_PARAMS)])
        self.assertEqual(sections["short-movies"]["label"], "Under 100 minutes: Drama")
        self.assertEqual({i["type"] for i in sections["short-movies"]["items"]}, {"movie"})

    def test_no_movie_genre_no_section(self):
        for i in range(1, 4):
            self.watch(i, [10764], media_type="tv")  # Reality: TV only
        sections = self.sections()
        self.assertFalse(self.calls_with("with_runtime.lte"))
        self.assertNotIn("short-movies", sections)


class BlindSpotTests(_Base):
    def history(self, n=20, years=None, languages=None):
        years = years or [1965, 1985, 1995, 2005, 2015]
        languages = languages or ["en"]
        for i in range(1, n + 1):
            self.watch(i, [DRAMA], year=years[i % len(years)], language=languages[i % len(languages)])

    def test_picks_the_most_recent_empty_decade_and_first_missing_language(self):
        self.history(years=[1965, 1985, 1995, 2005, 2015], languages=["en", "ko"])
        sections = self.sections()
        self.assertEqual(sections["blind-decade-1970"]["label"], "Nothing from the 1970s yet")
        self.assertEqual(sections["blind-lang-ja"]["label"], "You haven't watched anything in Japanese")
        decade_calls = {(c[0], c[1]): c[2] for c in self.calls_with("primary_release_date.gte")}
        self.assertEqual(decade_calls[("movie", "18")],
                         {"primary_release_date.gte": "1970-01-01", "primary_release_date.lte": "1979-12-31"})
        tv_decade = self.calls_with("first_air_date.gte")
        self.assertEqual([(c[0], c[1]) for c in tv_decade], [("tv", "18")])
        lang_calls = self.calls_with("with_original_language")
        self.assertEqual({(c[0], c[2]["with_original_language"]) for c in lang_calls}, {("movie", "ja"), ("tv", "ja")})

    def test_the_decade_runs_back_from_the_last_full_one(self):
        this_decade = (timezone.now().year // 10) * 10
        self.history(years=[1965, 1975, 1985, 1995, 2005])
        sections = self.sections()
        self.assertIn(f"blind-decade-{this_decade - 10}", sections)

    def test_no_gap_no_section(self):
        decades = list(range(1965, (timezone.now().year // 10) * 10, 10))
        self.history(n=len(decades) * 2 + 20, years=decades, languages=list(recommendations.BLIND_SPOT_LANGUAGES))
        sections = self.sections()
        self.assertFalse([k for k in sections if k.startswith("blind-")])
        self.assertFalse(self.calls_with("with_original_language"))

    def test_a_small_history_gets_none(self):
        self.history(n=19)
        sections = self.sections()
        self.assertFalse([k for k in sections if k.startswith("blind-")])

    def test_titles_without_year_or_language_dont_count(self):
        self.history(n=15)
        for i in range(100, 110):
            self.watch(i, [DRAMA], year=None, language=None)
        sections = self.sections()
        self.assertFalse([k for k in sections if k.startswith("blind-")])

    def test_a_thin_answer_drops_the_section(self):
        self.history()
        # Every title the language query returns is already watched.
        orig = recommendations.tmdb_client.discover.side_effect

        def thin(media_type, with_genres, page=1, extra=None):
            results = orig(media_type, with_genres, page, extra)
            if extra and "with_original_language" in extra:
                return results[:2]
            return results
        recommendations.tmdb_client.discover.side_effect = thin
        sections = self.sections()
        self.assertFalse([k for k in sections if k.startswith("blind-lang-")])


class FailureTests(_Base):
    def test_failed_discover_calls_mark_the_compute_failed(self):
        for i in range(1, 4):
            self.watch(i, [DRAMA])
        self.fail = True
        health = recommendations.FetchHealth()
        sections = recommendations._compute_for_you(self.user, health)
        self.assertTrue(health.failed)
        self.assertFalse([s for s in sections if s["key"] in ("short-movies", "hidden-gems")])

    def test_no_seeds_no_calls(self):
        self.assertEqual(recommendations._compute_for_you(self.user), [])
        self.assertEqual(self.calls, [])
