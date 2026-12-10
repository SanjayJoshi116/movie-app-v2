"""bound-rec-refresh: failure backoff, the per-run fill cap, the per-user daily
title budget, warm-up order, and the per-process refresh limit."""
import threading
from io import StringIO
from datetime import date, timedelta
from unittest.mock import patch

from django.contrib.auth.models import User
from django.core.cache import cache
from django.db import connection
from django.test import TransactionTestCase, override_settings
from django.utils import timezone
from rest_framework.test import APITestCase

from userdata import media_cache, metadata_backfill, recommendations, tmdb_budget
from django.core.management import call_command

from userdata.management.commands.compute_recommendations import users_to_warm
from userdata.models import RatingEntry, TMDBMediaCache, TmdbTitleBudget, UserRecommendationCache, WatchedEntry

from .test_recommendation_refresh import _section, _tmdb_down, _tmdb_ok

# No "more tomorrow" note (tmdb-budget-notice).
NO_NOTE = {"detailsPending": 0, "tmdbBudgetSpent": False}

FOR_YOU = "/api/recommendations/for-you/"
PERSONALIZED = "/api/recommendations/personalized/"


def _stale_row(user, sections=None):
    row = UserRecommendationCache.objects.create(user=user, for_you_json=sections or [_section("trending")])
    UserRecommendationCache.objects.filter(pk=row.pk).update(computed_at=timezone.now() - timedelta(days=2))
    return row


class _Base(APITestCase):
    def setUp(self):
        recommendations._computing_users.clear()
        recommendations._rerun_users.clear()
        self.addCleanup(recommendations._computing_users.clear)
        self.addCleanup(recommendations._rerun_users.clear)
        self.spawned = []
        patcher = patch.object(recommendations, "_spawn_refresh", side_effect=self.spawned.append)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.user = User.objects.create_user(username=f"b{id(self)}", password="Xk9#mQ2vTz8p")
        self.addCleanup(cache.delete, recommendations._backoff_key(self.user.id))
        self.client.force_authenticate(user=self.user)

    def _with(self, patches):
        for p in patches:
            p.start()
            self.addCleanup(p.stop)


class FailureBackoffTests(_Base):
    def setUp(self):
        super().setUp()
        WatchedEntry.objects.create(user=self.user, media_id=1, media_type="movie", title="A", genre_ids=[18])

    def _refuse(self):
        """A refresh whose result is refused because TMDB failed."""
        self._with(_tmdb_down())
        recommendations._refresh_cache(self.user)
        recommendations._computing_users.clear()

    def test_polls_during_backoff_start_no_refresh_and_serve_stored_result(self):
        _stale_row(self.user)
        self._refuse()
        self.assertTrue(recommendations.in_failure_backoff(self.user.id))
        for _ in range(5):
            for url in (FOR_YOU, PERSONALIZED):
                res = self.client.get(url)
                self.assertEqual(res.data["status"], "ready")
        self.assertEqual(self.spawned, [])
        self.assertEqual(self.client.get(FOR_YOU).data["sections"], [_section("trending")])

    def test_no_row_during_backoff_is_unavailable_without_retriggering(self):
        """fix-recs-sweep-b5: nothing is computing, so not "pending"."""
        self._refuse()
        self.assertFalse(UserRecommendationCache.objects.filter(user=self.user).exists())
        for _ in range(3):
            for url in (FOR_YOU, PERSONALIZED):
                self.assertEqual(
                    self.client.get(url).data,
                    {"status": "unavailable", "sections": [], "seedCount": 1, **NO_NOTE},
                )
        self.assertEqual(self.spawned, [])

    def test_no_row_is_pending_again_once_the_backoff_ends(self):
        self._refuse()
        cache.delete(recommendations._backoff_key(self.user.id))
        self.assertEqual(self.client.get(FOR_YOU).data["status"], "pending")
        self.assertEqual(self.spawned, [self.user.id])

    def test_a_data_change_still_refreshes(self):
        _stale_row(self.user)
        self._refuse()
        with self.captureOnCommitCallbacks(execute=True):
            WatchedEntry.objects.create(user=self.user, media_id=2, media_type="movie", title="B")
        self.assertEqual(self.spawned, [self.user.id])
        self.assertFalse(recommendations.in_failure_backoff(self.user.id))

    def test_after_the_backoff_a_stale_poll_refreshes(self):
        _stale_row(self.user)
        self._refuse()
        cache.delete(recommendations._backoff_key(self.user.id))  # the timeout passed
        self.client.get(FOR_YOU)
        self.assertEqual(self.spawned, [self.user.id])

    def test_a_saved_refresh_sets_no_backoff(self):
        self._with(_tmdb_ok())
        recommendations._refresh_cache(self.user)
        self.assertFalse(recommendations.in_failure_backoff(self.user.id))


class FillCapTests(_Base):
    def _watch(self, n, start=1):
        now = timezone.now()
        WatchedEntry.objects.bulk_create([
            WatchedEntry(user=self.user, media_id=i, media_type="movie", title=f"M{i}",
                         watched_at=now - timedelta(minutes=i), genre_ids=[18])
            for i in range(start, start + n)
        ])
        return recommendations._seeds(self.user)[0]

    def test_one_run_fetches_at_most_the_cap_newest_first_and_isnt_a_failure(self):
        entries = self._watch(250)
        health = recommendations.FetchHealth()
        with patch.object(recommendations.tmdb_client, "get_details_with_cast",
                          return_value={"genre_ids": [18], "top_cast": []}) as get:
            rows = recommendations._fill_media_cache(entries, health)
        self.assertEqual(get.call_count, recommendations.MAX_FILL_PER_RUN)
        fetched = {c.args[0] for c in get.call_args_list}
        self.assertEqual(fetched, set(range(1, 201)))  # newest watches (lowest minutes ago)
        self.assertFalse(health.failed)
        self.assertEqual(sum(r is not None for r in rows.values()), 200)

    def test_stale_rows_oldest_first_and_unfetched_ones_still_returned(self):
        entries = self._watch(250)
        TMDBMediaCache.objects.bulk_create([
            TMDBMediaCache(media_id=i, media_type="movie", genre_ids=[35], top_cast=[]) for i in range(1, 251)
        ])
        for i in range(1, 251):
            # Title 250 was cached longest ago.
            TMDBMediaCache.objects.filter(media_id=i).update(cached_at=timezone.now() - timedelta(days=8, minutes=i))
        with patch.object(recommendations.tmdb_client, "get_details_with_cast",
                          return_value={"genre_ids": [18], "top_cast": []}) as get:
            rows = recommendations._fill_media_cache(entries)
        self.assertEqual({c.args[0] for c in get.call_args_list}, set(range(51, 251)))
        self.assertEqual(len(rows), 250)
        self.assertEqual(rows[(1, "movie")].genre_ids, [35])  # stale, kept, still used

    def test_lookup_is_chunked_per_type_not_one_condition_per_title(self):
        entries = self._watch(2500)
        with self.assertNumQueries(3) as ctx:  # 2,500 movie ids in chunks of 1,000
            rows = media_cache.cached_rows(entries)
        self.assertEqual(rows, {})
        self.assertTrue(all(" OR " not in q["sql"] for q in ctx.captured_queries))


class BudgetTests(_Base):
    def test_take_grants_up_to_the_daily_limit_and_resets_the_next_day(self):
        self.assertEqual(tmdb_budget.take(self.user.id, 600), 600)
        self.assertEqual(tmdb_budget.take(self.user.id, 600), tmdb_budget.DAILY_TITLE_FETCHES - 600)
        self.assertEqual(tmdb_budget.take(self.user.id, 5), 0)
        TmdbTitleBudget.objects.filter(user=self.user).update(day=date(2000, 1, 1))
        self.assertEqual(tmdb_budget.take(self.user.id, 5), 5)

    def test_spent_budget_writes_nothing(self):
        tmdb_budget.take(self.user.id, tmdb_budget.DAILY_TITLE_FETCHES)
        with patch.object(TmdbTitleBudget, "save") as save:
            self.assertEqual(tmdb_budget.take(self.user.id, 5), 0)
        save.assert_not_called()

    def test_clear_and_import_loop_stops_at_the_budget(self):
        calls = []

        def fetch(entry):
            calls.append(entry.pk)
            return {"genre_ids": [], "original_language": "??", "release_year": -1, "top_cast": [], "not_found": True}

        with patch.object(metadata_backfill, "fetch_entry_metadata", side_effect=fetch):
            for round_ in range(15):
                WatchedEntry.objects.filter(user=self.user).delete()
                WatchedEntry.objects.bulk_create([
                    WatchedEntry(user=self.user, media_id=100_000 * round_ + i + 1, media_type="movie", title="x")
                    for i in range(500)
                ])
                metadata_backfill.backfill_entries(list(WatchedEntry.objects.filter(user=self.user)))
        self.assertEqual(len(calls), tmdb_budget.DAILY_TITLE_FETCHES)

    def test_budget_used_up_mid_refresh_still_saves(self):
        for i in range(1, 5):
            WatchedEntry.objects.create(user=self.user, media_id=i, media_type="movie", title=f"M{i}", genre_ids=[18])
        tmdb_budget.take(self.user.id, tmdb_budget.DAILY_TITLE_FETCHES)
        self._with(_tmdb_ok())
        with patch.object(recommendations.tmdb_client, "get_details_with_cast") as details:
            recommendations._refresh_cache(self.user)
        details.assert_not_called()
        self.assertTrue(UserRecommendationCache.objects.filter(user=self.user).exists())
        self.assertFalse(recommendations.in_failure_backoff(self.user.id))


class BudgetConcurrencyTests(TransactionTestCase):
    def test_concurrent_takes_never_exceed_the_limit(self):
        user = User.objects.create_user(username="conc", password="Xk9#mQ2vTz8p")
        granted = []
        barrier = threading.Barrier(4)

        def worker():
            try:
                barrier.wait()
                for _ in range(10):
                    granted.append(tmdb_budget.take(user.id, 40))
            finally:
                connection.close()

        threads = [threading.Thread(target=worker) for _ in range(4)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        self.assertEqual(sum(granted), tmdb_budget.DAILY_TITLE_FETCHES)
        self.assertEqual(TmdbTitleBudget.objects.get(user=user).used, tmdb_budget.DAILY_TITLE_FETCHES)


class WarmupOrderTests(APITestCase):
    def test_skips_fresh_and_orders_missing_then_oldest(self):
        def user(name, computed_hours_ago=None):
            u = User.objects.create_user(username=name, password="Xk9#mQ2vTz8p")
            WatchedEntry.objects.create(user=u, media_id=1, media_type="movie", title="A")
            if computed_hours_ago is not None:
                row = UserRecommendationCache.objects.create(user=u)
                UserRecommendationCache.objects.filter(pk=row.pk).update(
                    computed_at=timezone.now() - timedelta(hours=computed_hours_ago)
                )
            return u

        fresh = user("fresh", 1)
        stale_newer = user("stale_newer", 20)
        stale_oldest = user("stale_oldest", 100)
        missing = user("missing")
        User.objects.create_user(username="no_history", password="Xk9#mQ2vTz8p")
        order = list(users_to_warm())
        self.assertEqual(order, [missing, stale_oldest, stale_newer])
        self.assertNotIn(fresh, order)

    def test_rated_only_users_are_warmed_if_they_like_something(self):
        # taste-seed: a rating above 4 seeds recommendations on its own.
        liked = User.objects.create_user(username="liked", password="Xk9#mQ2vTz8p")
        RatingEntry.objects.create(user=liked, media_id=1, media_type="movie", title="A", user_rating=8)
        disliked = User.objects.create_user(username="disliked", password="Xk9#mQ2vTz8p")
        RatingEntry.objects.create(user=disliked, media_id=1, media_type="movie", title="A", user_rating=4)
        self.assertEqual(list(users_to_warm()), [liked])


class WarmupBackoffTests(APITestCase):
    """fix-config-sweep-b7: the warm-up runs in its own process, so it backs off
    through the shared marker the same way a background refresh does."""

    def setUp(self):
        self.user = User.objects.create_user(username="warm", password="Xk9#mQ2vTz8p")
        WatchedEntry.objects.create(user=self.user, media_id=1, media_type="movie", title="A")
        _stale_row(self.user)
        self.addCleanup(cache.delete, recommendations._backoff_key(self.user.id))

    def _warm(self, tmdb_fails=False):
        """Run the real command and save; only the computes are stubbed (empty
        result, the shared FetchHealth marked failed when TMDB is down)."""
        def compute(user, health, data=None):
            if tmdb_fails:
                health.mark_failed()
            return []
        with patch.object(recommendations, "_compute_for_you", side_effect=compute) as for_you, \
                patch.object(recommendations, "_compute_personalized", side_effect=compute):
            call_command("compute_recommendations", stdout=StringIO(), stderr=StringIO())
        return for_you

    def test_refused_result_sets_the_backoff(self):
        self._warm(tmdb_fails=True)
        self.assertTrue(recommendations.in_failure_backoff(self.user.id))

    def test_saved_result_sets_none(self):
        self._warm()
        self.assertFalse(recommendations.in_failure_backoff(self.user.id))

    def test_superseded_result_sets_none(self):
        UserRecommendationCache.objects.filter(user=self.user).update(
            source_started_at=timezone.now() + timedelta(hours=1),
        )
        self._warm()
        self.assertFalse(recommendations.in_failure_backoff(self.user.id))

    def test_user_in_backoff_is_skipped(self):
        cache.set(recommendations._backoff_key(self.user.id), 1, recommendations.REFRESH_FAILURE_BACKOFF)
        self._warm().assert_not_called()

    def test_user_being_refreshed_is_skipped(self):
        # The server runs beside the warm-up, so a request may already have
        # started this user's refresh.
        UserRecommendationCache.objects.filter(user=self.user).update(refreshing_since=timezone.now())
        self._warm().assert_not_called()

    def test_user_refreshed_since_the_list_was_read_is_skipped(self):
        # A request saved a fresh result after users_to_warm() ran.
        UserRecommendationCache.objects.filter(user=self.user).update(computed_at=timezone.now())
        self._warm().assert_not_called()

    def test_claims_the_user_while_computing_and_clears_after(self):
        """fix-data-sweep-b6: the warm-up marks the row refreshing, so a poll
        on any process reports pending and starts nothing meanwhile."""
        seen = []

        def compute(user, health, data=None):
            seen.append(UserRecommendationCache.objects.get(user=user).refreshing_since)
            return []
        with patch.object(recommendations, "_compute_for_you", side_effect=compute), \
                patch.object(recommendations, "_compute_personalized", return_value=[]):
            call_command("compute_recommendations", stdout=StringIO(), stderr=StringIO())
        self.assertIsNotNone(seen[0])
        self.assertIsNone(UserRecommendationCache.objects.get(user=self.user).refreshing_since)

    def test_failed_compute_clears_only_its_own_stamp(self):
        newer = timezone.now() + timedelta(seconds=5)

        def compute(user, health, data=None):
            raise RuntimeError("boom")
        with patch.object(recommendations, "_compute_for_you", side_effect=compute):
            call_command("compute_recommendations", stdout=StringIO(), stderr=StringIO())
        self.assertIsNone(UserRecommendationCache.objects.get(user=self.user).refreshing_since)

        def compute_then_restamp(user, health, data=None):
            UserRecommendationCache.objects.filter(user=user).update(refreshing_since=newer)
            raise RuntimeError("boom")
        UserRecommendationCache.objects.filter(user=self.user).update(refreshing_since=None)
        with patch.object(recommendations, "_compute_for_you", side_effect=compute_then_restamp):
            call_command("compute_recommendations", stdout=StringIO(), stderr=StringIO())
        self.assertEqual(UserRecommendationCache.objects.get(user=self.user).refreshing_since, newer)

    def test_claim_left_by_a_killed_run_ages_out_quickly(self):
        """The 30 s cap kills the command without `finally`: its claim must
        not block the user's polls for the whole REFRESH_STATUS_WINDOW."""
        from userdata.management.commands.compute_recommendations import WARMUP_CLAIM_TTL
        stamp = recommendations.claim_stale_refresh(self.user.id, live_for=WARMUP_CLAIM_TTL)
        row = UserRecommendationCache.objects.get(user=self.user)
        self.assertEqual(row.refreshing_since, stamp)
        self.assertTrue(recommendations._is_refreshing(self.user.id, row))
        later = timezone.now() + WARMUP_CLAIM_TTL + timedelta(seconds=1)
        with patch.object(recommendations.timezone, "now", return_value=later):
            self.assertFalse(recommendations._is_refreshing(self.user.id, row))

    def test_claim_db_error_skips_the_user_without_aborting(self):
        other = User.objects.create_user(username="warm2", password="Xk9#mQ2vTz8p")
        WatchedEntry.objects.create(user=other, media_id=2, media_type="movie", title="B")
        _stale_row(other)
        real = recommendations.claim_stale_refresh
        calls = []

        def flaky(user_id, **kw):
            calls.append(user_id)
            if user_id == self.user.id:
                with patch.object(recommendations.UserRecommendationCache.objects, "filter",
                                  side_effect=recommendations.DBError("reset")), \
                        self.assertLogs("userdata.recommendations", "WARNING"):
                    return real(user_id, **kw)
            return real(user_id, **kw)
        command = "userdata.management.commands.compute_recommendations"
        with patch(f"{command}.claim_stale_refresh", side_effect=flaky):
            for_you = self._warm()
        self.assertEqual(sorted(calls), sorted([self.user.id, other.id]))
        self.assertEqual(for_you.call_count, 1)  # only the other user computed

    def test_user_without_a_stored_result_is_computed(self):
        UserRecommendationCache.objects.filter(user=self.user).delete()
        self._warm().assert_called_once()

    @override_settings(TMDB_API_KEY="k3y-s3cret-value")
    def test_failure_line_is_redacted(self):
        url = "https://api.themoviedb.org/3/discover/movie?api_key=k3y-s3cret-value&session_id=abc123"
        err = StringIO()
        with patch.object(recommendations, "_compute_for_you", side_effect=RuntimeError(f"401 for url: {url}")):
            call_command("compute_recommendations", stdout=StringIO(), stderr=err)
        self.assertIn("failed:", err.getvalue())
        self.assertNotIn("k3y-s3cret-value", err.getvalue())
        self.assertNotIn("abc123", err.getvalue())

    def test_backoff_is_set_after_the_save_transaction(self):
        depth = []
        real_set = recommendations.cache.set

        def record(*args, **kwargs):
            depth.append(len(connection.atomic_blocks))
            return real_set(*args, **kwargs)
        baseline = len(connection.atomic_blocks)  # the test case's own transaction
        with patch.object(recommendations.cache, "set", side_effect=record):
            self._warm(tmdb_fails=True)
        self.assertEqual(depth, [baseline])


class RefreshConcurrencyTests(APITestCase):
    def setUp(self):
        recommendations._computing_users.clear()
        recommendations._rerun_users.clear()
        self.addCleanup(recommendations._computing_users.clear)
        self.addCleanup(recommendations._rerun_users.clear)

    def test_at_most_four_compute_at_once_and_all_finish(self):
        running, peak, done = [0], [0], []
        lock = threading.Lock()
        release = threading.Event()

        def fake_refresh(user_id):
            with lock:
                running[0] += 1
                peak[0] = max(peak[0], running[0])
            release.wait(5)
            with lock:
                running[0] -= 1
                done.append(user_id)

        with patch.object(recommendations, "_refresh_cache_by_id", side_effect=fake_refresh), \
                patch.object(recommendations.connection, "close"):
            threads = [threading.Thread(target=recommendations._refresh_thread, args=(i,)) for i in range(20)]
            for t in threads:
                t.start()
            for _ in range(50):
                with lock:
                    if running[0] == recommendations.MAX_CONCURRENT_REFRESHES:
                        break
                threading.Event().wait(0.02)
            release.set()
            for t in threads:
                t.join(5)
        self.assertEqual(peak[0], recommendations.MAX_CONCURRENT_REFRESHES)
        self.assertEqual(sorted(done), list(range(20)))

    def test_thread_start_failure_releases_the_user(self):
        user = User.objects.create_user(username="nostart", password="Xk9#mQ2vTz8p")
        UserRecommendationCache.objects.create(user=user)
        no_thread = RuntimeError("can't start new thread")
        with patch.object(recommendations.threading.Thread, "start", side_effect=no_thread), \
                self.assertLogs("userdata.recommendations", level="ERROR"):
            recommendations.request_refresh(user.id, rerun_if_running=False)
        self.assertNotIn(user.id, recommendations._computing_users)
        self.assertIsNone(UserRecommendationCache.objects.get(user=user).refreshing_since)
