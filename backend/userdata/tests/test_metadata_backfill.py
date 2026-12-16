import threading
import time
from datetime import timedelta
from unittest.mock import MagicMock, patch

import requests
from django.contrib.auth.models import User
from django.utils import timezone
from django.test import SimpleTestCase
from rest_framework.test import APITestCase

from userdata import metadata_backfill, tmdb_budget
from userdata.metadata_backfill import BackfillResult, backfill_entries, entry_needs_metadata, request_backfill
from userdata.models import TMDBMediaCache, WatchedEntry
from userdata.recommendations import _ensure_cached


def _http_error(status):
    resp = MagicMock(status_code=status)
    return requests.HTTPError(response=resp)


def _details(genres=(18, 80), lang="ja", date="2001-07-20"):
    return {"genres": [{"id": g, "name": str(g)} for g in genres], "original_language": lang, "release_date": date}


class _Base(APITestCase):
    def setUp(self):
        metadata_backfill._running.clear()
        metadata_backfill._failed_at.clear()
        self.user = User.objects.create_user(username="meta", password="Xk9#mQ2vTz8p")
        self.client.force_authenticate(user=self.user)

    def _entry(self, media_id=1, **kw):
        return WatchedEntry.objects.create(
            user=self.user, media_id=media_id, media_type="movie", title=f"T{media_id}", **kw
        )


class EnsureCachedTests(_Base):
    @patch("userdata.recommendations.tmdb_client.get_details_with_cast", side_effect=requests.ConnectionError())
    def test_failed_refresh_keeps_good_stale_row(self, _):
        entry = self._entry()
        row = TMDBMediaCache.objects.create(
            media_id=1, media_type="movie", genre_ids=[18], top_cast=[{"id": 5, "name": "A"}]
        )
        TMDBMediaCache.objects.filter(pk=row.pk).update(cached_at=timezone.now() - timedelta(days=30))

        result = _ensure_cached(entry)

        self.assertEqual(result.genre_ids, [18])
        row.refresh_from_db()
        self.assertEqual(row.genre_ids, [18])
        self.assertEqual(row.top_cast, [{"id": 5, "name": "A"}])
        self.assertLess(row.cached_at, timezone.now() - timedelta(days=29))  # not re-stamped

    @patch("userdata.recommendations.tmdb_client.get_details_with_cast", side_effect=requests.ConnectionError())
    def test_failed_first_fetch_stores_nothing(self, _):
        self.assertIsNone(_ensure_cached(self._entry()))
        self.assertFalse(TMDBMediaCache.objects.exists())


class BackfillTests(_Base):
    @patch("userdata.tmdb_client._get", return_value=_details())
    def test_fills_genres_language_and_year(self, _):
        entry = self._entry()
        backfill_entries([entry])
        entry.refresh_from_db()
        self.assertEqual(
            (entry.genre_ids, entry.original_language, entry.release_year), ([18, 80], "ja", 2001)
        )
        self.assertFalse(entry_needs_metadata(entry))

    @patch("userdata.tmdb_client._get", return_value=_details())
    def test_two_watched_titles_get_top_genres_in_stats(self, _):
        a, b = self._entry(1), self._entry(2)
        backfill_entries([a, b])  # what the background thread runs
        res = self.client.get("/api/stats/")
        genres = {g["genre"] for g in res.data["topGenres"]}
        self.assertTrue(genres, res.data["topGenres"])

    @patch("userdata.tmdb_client._get", side_effect=_http_error(404))
    def test_not_found_sets_sentinels_and_is_not_refetched(self, get):
        entry = self._entry()
        backfill_entries([entry])
        entry.refresh_from_db()
        self.assertEqual((entry.original_language, entry.release_year), ("??", -1))
        self.assertFalse(entry_needs_metadata(entry))
        backfill_entries([entry])
        self.assertEqual(get.call_count, 1)

    @patch("userdata.tmdb_client._get", return_value=_details(genres=()))
    def test_title_without_genres_is_not_refetched(self, get):
        entry = self._entry()
        backfill_entries([entry])
        backfill_entries([entry])
        self.assertEqual(get.call_count, 1)

    @patch("userdata.tmdb_client._get", side_effect=requests.Timeout())
    def test_transient_failure_backs_off(self, get):
        entry = self._entry()
        backfill_entries([entry])
        backfill_entries([entry])
        self.assertEqual(get.call_count, 1)  # in backoff

        metadata_backfill._failed_at[entry.pk] = time.monotonic() - metadata_backfill.BACKOFF_SECONDS - 1
        backfill_entries([entry])
        self.assertEqual(get.call_count, 2)
        entry.refresh_from_db()
        self.assertIsNone(entry.original_language)  # failure stored nothing


class RequestBackfillTests(_Base):
    @patch("userdata.metadata_backfill.threading.Thread")
    def test_second_request_while_running_is_noop(self, thread):
        request_backfill(self.user.id)
        request_backfill(self.user.id)
        self.assertEqual(thread.call_count, 1)

        metadata_backfill._running.discard(self.user.id)  # first run finished
        request_backfill(self.user.id)
        self.assertEqual(thread.call_count, 2)

    @patch("userdata.stats_views.request_backfill")
    def test_stats_requests_backfill_only_when_needed(self, req):
        entry = self._entry()
        self.client.get("/api/stats/")
        req.assert_called_once_with(self.user.id)

        WatchedEntry.objects.filter(pk=entry.pk).update(
            genre_ids=[18], original_language="en", release_year=1999, runtime_minutes=90,
        )
        req.reset_mock()
        self.client.get("/api/stats/")
        req.assert_not_called()


class RequestBackfillStartFailureTests(_Base):
    def test_failed_thread_start_releases_the_user(self):
        """fix-recs-sweep-b5: the user used to stay in _running for good."""
        with patch("threading.Thread.start", side_effect=RuntimeError("can't start new thread")), \
                self.assertLogs("userdata.metadata_backfill", level="ERROR"):
            request_backfill(self.user.id)
        self.assertNotIn(self.user.id, metadata_backfill._running)
        with patch("userdata.metadata_backfill.threading.Thread") as thread:
            request_backfill(self.user.id)
        thread.return_value.start.assert_called_once()


class WatchedPostMetadataTests(_Base):
    def test_post_keeps_supplied_language_and_year(self):
        res = self.client.post("/api/watched/", {
            "mediaId": 129, "mediaType": "movie", "title": "Spirited Away", "posterPath": None, "voteAverage": 8.5,
            "originalLanguage": "ja", "releaseYear": 2001,
        }, format="json")
        self.assertEqual(res.status_code, 201)
        entry = WatchedEntry.objects.get(user=self.user, media_id=129)
        self.assertEqual((entry.original_language, entry.release_year), ("ja", 2001))


class BackfillBoundsTests(_Base):
    def _entries(self, n, start=1):
        WatchedEntry.objects.bulk_create([
            WatchedEntry(user=self.user, media_id=i, media_type="movie", title=f"T{i}")
            for i in range(start, start + n)
        ])
        return list(WatchedEntry.objects.filter(user=self.user))

    @patch("userdata.tmdb_client._get", side_effect=_http_error(404))
    def test_unknown_ids_import_is_capped_per_run(self, get):
        backfill_entries(self._entries(500))
        self.assertEqual(get.call_count, metadata_backfill.MAX_PER_RUN)

    @patch("userdata.tmdb_client._get", return_value=_details())
    def test_large_library_fills_over_successive_runs(self, get):
        self._entries(250)
        for _ in range(3):
            backfill_entries(list(WatchedEntry.objects.filter(user=self.user)))
        self.assertEqual(get.call_count, 250)
        self.assertFalse(WatchedEntry.objects.filter(user=self.user, genre_ids=[]).exists())

    @patch("userdata.tmdb_client._get", return_value=_details())
    def test_newest_watches_fill_first(self, get):
        old = self._entry(1, watched_at=timezone.now() - timedelta(days=30))
        new = self._entry(2)
        with patch.object(metadata_backfill, "MAX_PER_RUN", 1):
            backfill_entries([old, new])
        self.assertEqual(get.call_args.args[0], "/movie/2")

    @patch("userdata.tmdb_client._get", side_effect=_http_error(404))
    def test_settled_entry_is_not_refetched_after_restart(self, get):
        entry = self._entry()
        backfill_entries([entry])
        metadata_backfill._failed_at.clear()  # a restart forgets all in-process state
        backfill_entries([WatchedEntry.objects.get(pk=entry.pk)])
        self.assertEqual(get.call_count, 1)
        self.assertTrue(WatchedEntry.objects.get(pk=entry.pk).metadata_settled)

    def test_failed_map_stays_bounded(self):
        with patch.object(metadata_backfill, "MAX_FAILED_TRACKED", 50):
            for pk in range(200):
                metadata_backfill._mark_failed(pk)
            self.assertLessEqual(len(metadata_backfill._failed_at), 50)
            self.assertIn(199, metadata_backfill._failed_at)  # the newest is kept

    def test_migration_settles_not_found_sentinel_rows(self):
        import importlib

        from django.apps import apps
        migration = importlib.import_module("userdata.migrations.0022_watchedentry_metadata_settled")
        sentinel = self._entry(1, genre_ids=[], original_language="??", release_year=-1)
        no_genres = self._entry(2, genre_ids=[], original_language="en", release_year=1999)
        filled = self._entry(3, genre_ids=[18], original_language="en", release_year=1999, runtime_minutes=90)
        migration.settle_not_found_rows(apps, None)
        settled = set(WatchedEntry.objects.filter(metadata_settled=True).values_list("pk", flat=True))
        self.assertEqual(settled, {sentinel.pk})
        self.assertTrue(entry_needs_metadata(WatchedEntry.objects.get(pk=no_genres.pk)))
        self.assertFalse(entry_needs_metadata(WatchedEntry.objects.get(pk=filled.pk)))


class BackfillCompletenessTests(_Base):
    """backfill_entries' return value: False when a failure left titles unfilled."""

    @patch("userdata.tmdb_client._get", return_value=_details())
    def test_clean_run_is_complete(self, _):
        self.assertTrue(backfill_entries([self._entry(1), self._entry(2)]).complete)

    @patch("userdata.tmdb_client._get", side_effect=_http_error(404))
    def test_not_found_is_complete(self, _):
        self.assertTrue(backfill_entries([self._entry()]).complete)

    @patch("userdata.tmdb_client._get", side_effect=requests.Timeout())
    def test_transient_failure_is_incomplete_but_its_backoff_is_not(self, get):
        """fix-recs-sweep-b5: an earlier failure still in backoff isn't this
        run's failure, so a later refresh isn't refused as an outage for it."""
        entry = self._entry()
        with self.assertLogs("userdata.metadata_backfill", level="WARNING") as logs:
            self.assertFalse(backfill_entries([entry]).complete)
        self.assertTrue(backfill_entries([entry]).complete)  # skipped while in backoff
        self.assertEqual(get.call_count, 1)
        # The type only: an HTTPError's text carries the URL with api_key.
        self.assertIn("Timeout", logs.output[0])
        self.assertNotIn("api_key", logs.output[0])

    def test_null_or_malformed_genres_store_none_and_complete(self):
        """fix-recs-sweep-b5: used to raise TypeError and fail every refresh."""
        answers = [
            {"genres": None, "original_language": None, "release_date": "2001-01-01"},
            {"genres": "drama", "original_language": 5},
            {"genres": [{"id": 18}, "x", {"id": "80"}, None]},
        ]
        for media_id, data in enumerate(answers, start=1):
            with self.subTest(data=data), patch("userdata.tmdb_client._get", return_value=data):
                entry = self._entry(media_id)
                self.assertTrue(backfill_entries([entry]).complete)
                entry.refresh_from_db()
                self.assertEqual(entry.genre_ids, [18] if media_id == 3 else [])
                self.assertEqual(entry.original_language, metadata_backfill.UNKNOWN_LANGUAGE)
                self.assertIsNotNone(entry.metadata_checked_at)

    @patch("userdata.tmdb_client._get", return_value=_details())
    def test_store_failure_is_incomplete(self, _):
        entry = self._entry()
        db_down = patch.object(
            metadata_backfill.WatchedEntry.objects, "filter", side_effect=metadata_backfill.DBError("db"),
        )
        with db_down, self.assertLogs("userdata.metadata_backfill", level="ERROR"):
            self.assertFalse(backfill_entries([entry]).complete)

    @patch("userdata.tmdb_client._get", return_value=_details())
    def test_run_cap_alone_is_complete(self, _):
        a, b = self._entry(1), self._entry(2)
        with patch.object(metadata_backfill, "MAX_PER_RUN", 1):
            self.assertTrue(backfill_entries([a, b]).complete)


BASICS = {"genre_ids": [18], "original_language": "en", "release_year": 1999}


class RuntimeFillTests(_Base):
    """library-runtimes: blank watch runtimes are filled, others never touched."""

    def _filled(self, media_id=1, **fields):
        return self._entry(media_id, **{**BASICS, **fields})

    def _fill(self, entry, data):
        with patch("userdata.tmdb_client._get", return_value=data) as get:
            backfill_entries([WatchedEntry.objects.get(pk=entry.pk)])
        entry.refresh_from_db()
        return get.call_count

    def test_blank_runtime_is_filled_on_a_title_that_has_its_genres(self):
        entry = self._filled(metadata_checked_at=timezone.now())
        self.assertTrue(entry_needs_metadata(entry))
        self.assertEqual(self._fill(entry, {**_details(), "runtime": 139}), 1)
        self.assertEqual((entry.runtime_minutes, entry.runtime_checked), (139, True))
        self.assertFalse(entry_needs_metadata(entry))

    def test_a_runtime_fetch_keeps_genres_tmdb_has_by_now(self):
        """Genre-less, and its 30-day recheck isn't due: the fetch is for the runtime."""
        entry = self._filled(genre_ids=[], metadata_checked_at=timezone.now() - timedelta(days=20))
        self.assertEqual(self._fill(entry, {**_details(), "runtime": 110}), 1)
        self.assertEqual((entry.genre_ids, entry.runtime_minutes), ([18, 80], 110))
        self.assertEqual((entry.original_language, entry.release_year), ("en", 1999))

    def test_entered_runtimes_are_kept(self):
        for media_id, entered in ((1, 95), (2, 0)):
            with self.subTest(entered=entered):
                entry = self._entry(media_id, runtime_minutes=entered)  # fetched for its genres
                self.assertEqual(self._fill(entry, {**_details(), "runtime": 139}), 1)
                self.assertEqual((entry.runtime_minutes, entry.genre_ids), (entered, [18, 80]))
                self.assertFalse(entry_needs_metadata(entry))

    def test_no_runtime_answer_stores_no_placeholder_and_waits_30_days(self):
        entry = self._filled()
        none_listed = {**_details(), "runtime": 0}
        self.assertEqual(self._fill(entry, none_listed), 1)
        self.assertEqual((entry.runtime_minutes, entry.runtime_checked), (None, True))
        self.assertEqual(self._fill(entry, none_listed), 0)
        WatchedEntry.objects.filter(pk=entry.pk).update(metadata_checked_at=timezone.now() - timedelta(days=31))
        TMDBMediaCache.objects.all().delete()
        self.assertEqual(self._fill(entry, {**_details(), "runtime": 88}), 1)
        self.assertEqual(entry.runtime_minutes, 88)

    def test_settled_title_is_not_fetched(self):
        entry = self._entry(original_language="??", release_year=-1, metadata_settled=True)
        self.assertEqual(self._fill(entry, {**_details(), "runtime": 139}), 0)
        self.assertIsNone(entry.runtime_minutes)

    @patch("userdata.tmdb_client._get", side_effect=_http_error(404))
    def test_title_dropped_by_tmdb_keeps_its_genres(self, _):
        entry = self._filled()
        self.assertTrue(backfill_entries([entry]).complete)
        entry.refresh_from_db()
        self.assertEqual((entry.genre_ids, entry.original_language, entry.release_year), ([18], "en", 1999))
        self.assertTrue(entry.metadata_settled)
        self.assertFalse(entry_needs_metadata(entry))

    @patch("userdata.tmdb_client._get", return_value={**_details(), "runtime": 100})
    def test_titles_missing_the_basics_come_first(self, get):
        runtime_only = self._filled(1)
        imported = self._entry(2, watched_at=timezone.now() - timedelta(days=900))
        with patch.object(metadata_backfill, "MAX_PER_RUN", 1):
            backfill_entries([runtime_only, imported])
        self.assertEqual(get.call_args.args[0], "/movie/2")

    @patch("userdata.tmdb_client._get", return_value={**_details(), "runtime": 100})
    def test_without_runtimes_only_titles_missing_the_basics_are_fetched(self, get):
        result = backfill_entries([self._filled(1), self._entry(2)], runtimes=False)
        self.assertEqual(result, BackfillResult(complete=True, fetched=1))
        self.assertEqual(get.call_args.args[0], "/movie/2")


class BackgroundRunSizeTests(_Base):
    """library-runtimes: one background run is up to five batches."""

    def setUp(self):
        super().setUp()
        for target, value in (("MAX_PER_RUN", 2), ("connection", MagicMock())):  # the test's own connection stays open
            p = patch.object(metadata_backfill, target, value)
            p.start()
            self.addCleanup(p.stop)

    def _run(self, titles, **get):
        WatchedEntry.objects.bulk_create([
            WatchedEntry(user=self.user, media_id=i, media_type="movie", title=f"T{i}") for i in range(1, titles + 1)
        ])
        with patch("userdata.tmdb_client._get", **get) as mock:
            metadata_backfill._run_backfill(self.user.id)
        return mock.call_count

    def test_at_most_five_batches(self):
        self.assertEqual(self._run(13, return_value=_details()), 10)
        self.assertEqual(WatchedEntry.objects.filter(original_language="ja").count(), 10)

    def test_ends_when_everything_is_filled(self):
        self.assertEqual(self._run(3, return_value=_details()), 3)

    def test_a_failed_batch_is_the_last(self):
        with self.assertLogs("userdata.metadata_backfill", level="WARNING"):
            self.assertEqual(self._run(8, side_effect=requests.Timeout()), 2)

    def test_stops_at_the_daily_budget(self):
        tmdb_budget.take(self.user.id, tmdb_budget.DAILY_TITLE_FETCHES - 3)
        self.assertEqual(self._run(8, return_value=_details()), 3)
        self.assertTrue(tmdb_budget.spent_today(self.user.id))


class BackfillConcurrencyCapTests(SimpleTestCase):
    """bound-background-load: at most MAX_CONCURRENT_BACKFILLS background
    backfills run at once per process; the rest wait without loading entries
    (so without a DB connection) and run after."""

    def test_backfills_beyond_the_cap_wait_their_turn(self):
        cap = metadata_backfill.MAX_CONCURRENT_BACKFILLS
        release = threading.Event()
        lock = threading.Lock()
        state = {"loading": 0, "max_loading": 0, "loaded": 0}

        def load(**_kw):
            # Stands in for the DB query: it must only run inside a slot.
            with lock:
                state["loading"] += 1
                state["max_loading"] = max(state["max_loading"], state["loading"])
            release.wait(5)
            with lock:
                state["loading"] -= 1
                state["loaded"] += 1
            return []

        users = range(1, cap + 4)
        with patch.object(metadata_backfill.WatchedEntry.objects, "filter", side_effect=load), \
                patch.object(metadata_backfill, "backfill_entries", return_value=BackfillResult()), \
                patch.object(metadata_backfill.connection, "close"):
            threads = [threading.Thread(target=metadata_backfill._run_backfill, args=(u,)) for u in users]
            for t in threads:
                t.start()
            deadline = time.monotonic() + 5
            while state["loading"] < cap and time.monotonic() < deadline:
                time.sleep(0.01)
            time.sleep(0.2)  # give the others a chance to (wrongly) start
            self.assertEqual(state["loading"], cap)
            release.set()
            for t in threads:
                t.join(5)
        self.assertEqual(state["max_loading"], cap)
        self.assertEqual(state["loaded"], len(users))
        self.assertEqual(metadata_backfill._running, set())


class FetchEntryMetadataShapeTests(_Base):
    def test_non_string_release_date_gives_unknown_year(self):
        """A malformed date must never raise: it would fail every refresh."""
        entry = self._entry()
        for date in (2020, None, ["2020"], {"y": 2020}):
            with patch("userdata.tmdb_client._get", return_value={"genres": [], "release_date": date}):
                details = metadata_backfill.fetch_entry_metadata(entry)
            self.assertEqual(details["release_year"], metadata_backfill.UNKNOWN_YEAR, date)
            self.assertFalse(details["not_found"])
