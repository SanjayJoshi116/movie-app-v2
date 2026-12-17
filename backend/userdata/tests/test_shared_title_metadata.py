"""shared-title-metadata: one TMDB details fetch per title serves both the
watched-entry metadata backfill and the title-details cache."""

from datetime import timedelta
from unittest.mock import patch

import requests
from django.contrib.auth.models import User
from django.db import DatabaseError as DBError
from django.db import IntegrityError, transaction
from django.test import TestCase
from django.utils import timezone

from userdata import media_cache, metadata_backfill, recommendations, tmdb_client
from userdata.metadata_backfill import backfill_entries, entry_needs_metadata
from userdata.models import TMDBMediaCache, TmdbTitleBudget, WatchedEntry

from .test_recommendation_refresh import _http_error, _tmdb_ok

DETAILS = "userdata.tmdb_client.get_details_with_cast"


def _details(genres=(18,), language="ja", year=2001, runtime=0):
    return {"genre_ids": list(genres), "original_language": language, "release_year": year,
            "runtime_minutes": runtime, "top_cast": [{"id": 5, "name": "A"}]}


def _grants(user):
    row = TmdbTitleBudget.objects.filter(user=user).first()
    return row.used if row else 0


class _Base(TestCase):
    def setUp(self):
        metadata_backfill._running.clear()
        metadata_backfill._failed_at.clear()
        self.addCleanup(metadata_backfill._failed_at.clear)
        self.user = User.objects.create_user(username="shared", password="Xk9#mQ2vTz8p")

    def entry(self, media_id=1, media_type="movie", **fields):
        fields.setdefault("user", self.user)
        return WatchedEntry.objects.create(media_id=media_id, media_type=media_type, title="T", **fields)

    def cache_row(self, media_id=1, age_days=0, **fields):
        row = TMDBMediaCache.objects.create(media_id=media_id, media_type="movie", **fields)
        TMDBMediaCache.objects.filter(pk=row.pk).update(cached_at=timezone.now() - timedelta(days=age_days))
        row.refresh_from_db()
        return row


class CopyFromCacheTests(_Base):
    def test_fresh_row_with_language_is_copied_without_tmdb_or_budget(self):
        row = self.cache_row(
            genre_ids=[18, 80], original_language="ko", release_year=2019, runtime_minutes=0, age_days=2,
        )
        entry = self.entry()
        with patch(DETAILS) as get:
            self.assertTrue(backfill_entries([entry]).complete)
        get.assert_not_called()
        self.assertEqual(_grants(self.user), 0)
        entry.refresh_from_db()
        self.assertEqual((entry.genre_ids, entry.original_language, entry.release_year), ([18, 80], "ko", 2019))
        self.assertEqual(entry.metadata_checked_at, row.cached_at)  # recheck counts from the real fetch
        self.assertFalse(entry.metadata_settled)
        self.assertFalse(entry_needs_metadata(entry))

    def test_stale_row_is_fetched(self):
        self.cache_row(genre_ids=[35], original_language="en", release_year=1999, age_days=8)
        entry = self.entry()
        with patch(DETAILS, return_value=_details()) as get:
            backfill_entries([entry])
        self.assertEqual(get.call_count, 1)
        entry.refresh_from_db()
        self.assertEqual(entry.original_language, "ja")

    def test_row_from_before_the_change_is_fetched_and_updated(self):
        self.cache_row(genre_ids=[35], top_cast=[], age_days=1)  # null language
        entry = self.entry()
        with patch(DETAILS, return_value=_details()) as get:
            backfill_entries([entry])
        self.assertEqual(get.call_count, 1)
        row = TMDBMediaCache.objects.get(media_id=1, media_type="movie")
        self.assertEqual((row.genre_ids, row.original_language, row.release_year), ([18], "ja", 2001))

    def test_not_found_row_settles_the_entry(self):
        self.cache_row(original_language="??", release_year=-1, not_found=True)
        entry = self.entry()
        with patch(DETAILS) as get:
            backfill_entries([entry])
        get.assert_not_called()
        entry.refresh_from_db()
        self.assertEqual((entry.original_language, entry.release_year, entry.metadata_settled), ("??", -1, True))
        self.assertFalse(entry_needs_metadata(entry))

    def test_row_with_a_runtime_fills_another_users_watch(self):
        with patch(DETAILS, return_value=_details(runtime=139)):
            backfill_entries([self.entry()])
        other = User.objects.create_user(username="second", password="Xk9#mQ2vTz8p")
        theirs = self.entry(user=other)
        with patch(DETAILS) as get:
            backfill_entries([theirs])
        get.assert_not_called()
        self.assertEqual(_grants(other), 0)
        theirs.refresh_from_db()
        self.assertEqual(theirs.runtime_minutes, 139)

    def test_row_without_a_runtime_answer_is_copied_when_the_watch_has_one(self):
        self.cache_row(genre_ids=[18], original_language="ko", release_year=2019)  # null runtime
        timed = self.entry(runtime_minutes=95)
        with patch(DETAILS) as get:
            backfill_entries([timed])
        get.assert_not_called()
        timed.refresh_from_db()
        self.assertEqual((timed.original_language, timed.runtime_minutes), ("ko", 95))

    def test_row_without_a_runtime_answer_is_copied_when_runtimes_are_left_out(self):
        self.cache_row(genre_ids=[18], original_language="ko", release_year=2019)  # null runtime
        entry = self.entry()
        with patch(DETAILS) as get:
            self.assertTrue(backfill_entries([entry], runtimes=False).complete)
        get.assert_not_called()
        self.assertEqual(_grants(self.user), 0)
        entry.refresh_from_db()
        self.assertEqual((entry.genre_ids, entry.original_language, entry.runtime_checked), ([18], "ko", False))
        self.assertTrue(entry_needs_metadata(entry))  # Stats still asks for the runtime

    def test_row_without_a_runtime_answer_is_fetched_for_a_blank_runtime(self):
        self.cache_row(genre_ids=[18], original_language="ko", release_year=2019)  # null runtime
        blank = self.entry()
        with patch(DETAILS, return_value=_details(runtime=139)) as get:
            backfill_entries([blank])
        self.assertEqual(get.call_count, 1)
        blank.refresh_from_db()
        self.assertEqual(blank.runtime_minutes, 139)
        self.assertEqual(TMDBMediaCache.objects.get(media_id=1, media_type="movie").runtime_minutes, 139)


class BackfillFillsCacheTests(_Base):
    def test_backfill_fetch_upserts_the_cache_row(self):
        entry = self.entry()
        with patch(DETAILS, return_value=_details()):
            backfill_entries([entry])
        row = TMDBMediaCache.objects.get(media_id=1, media_type="movie")
        self.assertEqual(
            (row.genre_ids, row.original_language, row.release_year, row.top_cast, row.not_found),
            ([18], "ja", 2001, [{"id": 5, "name": "A"}], False),
        )
        seeds = recommendations._seeds(self.user)[0]
        with patch(DETAILS) as get:
            rows = recommendations._fill_media_cache(seeds)
        get.assert_not_called()
        self.assertEqual(rows[(1, "movie")].pk, row.pk)

    def test_backfill_not_found_stores_a_not_found_row(self):
        entry = self.entry()
        with patch(DETAILS, side_effect=_http_error(404)):
            self.assertTrue(backfill_entries([entry]).complete)
        row = TMDBMediaCache.objects.get(media_id=1, media_type="movie")
        self.assertEqual(
            (row.genre_ids, row.top_cast, row.original_language, row.release_year, row.not_found),
            ([], [], "??", -1, True),
        )
        entry.refresh_from_db()
        self.assertTrue(entry.metadata_settled)

    def test_failed_fetch_stores_no_cache_row(self):
        entry = self.entry()
        with patch(DETAILS, side_effect=requests.Timeout()), self.assertLogs("userdata.metadata_backfill", "WARNING"):
            self.assertFalse(backfill_entries([entry]).complete)
        self.assertFalse(TMDBMediaCache.objects.exists())

    def test_recommendations_fill_stores_language_and_year(self):
        self.entry()
        seeds = recommendations._seeds(self.user)[0]
        with patch(DETAILS, return_value=_details(language="fr", year=1960)):
            recommendations._fill_media_cache(seeds)
        row = TMDBMediaCache.objects.get(media_id=1, media_type="movie")
        self.assertEqual((row.original_language, row.release_year, row.not_found), ("fr", 1960, False))


class OneFetchPerRefreshTests(_Base):
    def test_refresh_over_new_titles_fetches_each_once(self):
        n = 6
        for i in range(1, n + 1):
            self.entry(media_id=i)
        patches = [p for p in _tmdb_ok() if p.attribute not in ("backfill_entries", "get_details_with_cast")]
        for p in patches:
            p.start()
            self.addCleanup(p.stop)
        health = recommendations.FetchHealth()
        data = recommendations.SeedData(self.user, health)
        with patch(DETAILS, side_effect=lambda media_id, media_type: _details(genres=(18 + media_id % 2,))) as get:
            recommendations._compute_personalized(self.user, health, data)
        self.assertEqual(get.call_count, n)
        self.assertEqual(sorted(c.args[0] for c in get.call_args_list), list(range(1, n + 1)))
        self.assertEqual(_grants(self.user), n)
        self.assertFalse(WatchedEntry.objects.filter(user=self.user, original_language__isnull=True).exists())
        self.assertFalse(health.failed)


# The same cases as RUNTIME_CASES in src/utils/__tests__/watchRuntime.test.ts
# (0 here is undefined there): the two rules must not drift apart.
RUNTIME_CASES = [
    ("movie", {"runtime": 139}, 139),
    ("movie", {"runtime": 99.5}, 100),
    ("movie", {"runtime": 0}, 0),
    ("movie", {"runtime": None}, 0),
    ("movie", {"runtime": -5}, 0),
    ("movie", {"runtime": "139"}, 0),
    ("movie", {"runtime": True}, 0),
    ("movie", {}, 0),
    ("tv", {"number_of_episodes": 62, "episode_run_time": [47, 58]}, 2914),
    ("tv", {"number_of_episodes": 10, "episode_run_time": [], "last_episode_to_air": {"runtime": 50}}, 500),
    ("tv", {"number_of_episodes": 10, "episode_run_time": None, "last_episode_to_air": {"runtime": 50}}, 500),
    ("tv", {"number_of_episodes": 10, "episode_run_time": [0], "last_episode_to_air": {"runtime": 50}}, 500),
    ("tv", {"number_of_episodes": 10, "episode_run_time": "45"}, 0),
    ("tv", {"number_of_episodes": 10, "episode_run_time": [], "last_episode_to_air": None}, 0),
    ("tv", {"number_of_episodes": 10, "last_episode_to_air": {"runtime": None}}, 0),
    ("tv", {"number_of_episodes": 0, "episode_run_time": [45]}, 0),
    ("tv", {"number_of_episodes": "10", "episode_run_time": [45]}, 0),
]


class RuntimeParseTests(_Base):
    def test_runtime_cases(self):
        for media_type, data, minutes in RUNTIME_CASES:
            with self.subTest(media_type=media_type, data=data):
                parsed = tmdb_client.parse_title_metadata(data, media_type)["runtime_minutes"]
                self.assertEqual(parsed, minutes)
                self.assertIs(type(parsed), int)

    def test_runtime_past_the_column_is_unknown(self):
        for media_type, data in (
            ("movie", {"runtime": 2**31}),
            ("tv", {"number_of_episodes": 2**20, "episode_run_time": [2**20]}),
            ("tv", {"number_of_episodes": 10, "last_episode_to_air": "x"}),
        ):
            with self.subTest(data=data):
                self.assertEqual(tmdb_client.parse_title_metadata(data, media_type)["runtime_minutes"], 0)


class ParseAndStoreGuardTests(_Base):
    """code review: what TMDB sends must never break a save the DB rules refuse."""

    def test_out_of_range_year_and_long_language_are_stored_safely(self):
        for date, year in (("9999-01-01", -1), ("0000-01-01", 0), ("3000-12-31", 3000), ("-001-01-01", -1)):
            with self.subTest(date=date):
                parsed = tmdb_client.parse_title_metadata({"release_date": date}, "movie")
                self.assertEqual(parsed["release_year"], year)
        parsed = tmdb_client.parse_title_metadata({"original_language": "x" * 30}, "tv")
        self.assertEqual(parsed["original_language"], "x" * 10)

    def test_malformed_cast_never_fails_the_metadata(self):
        body = {
            "genres": [{"id": 18}], "original_language": "en", "first_air_date": "2008-01-20",
            "aggregate_credits": {"cast": [
                {"id": 1}, {"id": 2, "name": "B"}, "x", {"name": "C"},
                {"id": 3, "name": "D", "profile_path": "/d.jpg"}, {"id": 4, "name": "E", "profile_path": 7},
            ]},
        }
        with patch("userdata.tmdb_client._get", return_value=body):
            details = tmdb_client.get_details_with_cast(1396, "tv")
        # follow-suggestions: the photo path is kept, a missing or malformed one is None.
        self.assertEqual(details["top_cast"], [
            {"id": 2, "name": "B", "profile_path": None},
            {"id": 3, "name": "D", "profile_path": "/d.jpg"},
            {"id": 4, "name": "E", "profile_path": None},
        ])
        self.assertEqual(details["genre_ids"], [18])
        with patch("userdata.tmdb_client._get", return_value={**body, "aggregate_credits": "nope"}):
            self.assertEqual(tmdb_client.get_details_with_cast(1396, "tv")["top_cast"], [])

    def test_refused_cache_write_raises_instead_of_reading_as_a_race(self):
        entry = self.entry()
        bad = {**_details(), "release_year": 5000}  # past the parser: a bug
        with self.assertRaises(IntegrityError), transaction.atomic():
            media_cache.store_details(entry, bad, None)

    def test_failed_copy_leaves_entries_as_they_were(self):
        self.cache_row(genre_ids=[18], original_language="ko", release_year=2019, runtime_minutes=0)
        entry = self.entry()
        with patch.object(WatchedEntry.objects, "bulk_update", side_effect=DBError("db")), \
                patch(DETAILS) as get, self.assertLogs("userdata.metadata_backfill", "ERROR"):
            self.assertFalse(backfill_entries([entry], rows=None).complete)
        get.assert_not_called()  # not refetched in the same run
        self.assertIsNone(entry.original_language)
        self.assertNotIn(entry.pk, metadata_backfill._failed_at)
