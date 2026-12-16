"""tmdb-budget-notice: Stats and recommendations say when title details wait
for tomorrow's TMDB fetch budget."""
import re
from datetime import date
from pathlib import Path
from unittest.mock import patch

from django.contrib.auth.models import User
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APITestCase

from userdata import recommendations, tmdb_budget
from userdata.models import TMDBMediaCache, TmdbTitleBudget, UserRecommendationCache, WatchedEntry

from .test_rec_refresh_bounds import _Base
from .test_recommendation_refresh import _section, _tmdb_ok

FOR_YOU = "/api/recommendations/for-you/"
PERSONALIZED = "/api/recommendations/personalized/"


def _spend(user, used=tmdb_budget.DAILY_TITLE_FETCHES, day=None):
    """Spend `used` of today's grant through the real path; `day` back-dates it."""
    tmdb_budget.take(user.id, used)
    if day:
        TmdbTitleBudget.objects.filter(user=user).update(day=day)


class SpentTodayTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="budget", password="Xk9#mQ2vTz8p")

    def test_no_row_is_not_spent(self):
        self.assertFalse(tmdb_budget.spent_today(self.user.id))

    def test_an_earlier_day_is_not_spent(self):
        _spend(self.user, day=date(2000, 1, 1))
        self.assertFalse(tmdb_budget.spent_today(self.user.id))

    def test_partly_used_is_not_spent(self):
        _spend(self.user, used=tmdb_budget.DAILY_TITLE_FETCHES - 1)
        self.assertFalse(tmdb_budget.spent_today(self.user.id))

    def test_used_up_today_is_spent_and_reading_writes_nothing(self):
        _spend(self.user)
        with patch.object(TmdbTitleBudget, "save") as save:
            self.assertTrue(tmdb_budget.spent_today(self.user.id))
        save.assert_not_called()


@patch("userdata.stats_views.request_backfill")
@patch("userdata.tmdb_client.cached_genre_names", return_value={})
class StatsBudgetTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="stats", password="Xk9#mQ2vTz8p")
        self.client.force_authenticate(user=self.user)

    def _watch(self, i, **fields):
        defaults = {"genre_ids": [18], "original_language": "en", "release_year": 2000, "runtime_minutes": 100}
        return WatchedEntry.objects.create(
            user=self.user, media_id=i, media_type="movie", title=f"M{i}", **{**defaults, **fields},
        )

    def _stats(self):
        res = self.client.get("/api/stats/")
        self.assertEqual(res.status_code, 200)
        return res.data["metadataPending"], res.data["tmdbBudgetSpent"]

    def test_pending_titles_with_the_budget_spent(self, _names, backfill):
        self._watch(1)
        for i in range(2, 5):
            self._watch(i, original_language=None, release_year=None, genre_ids=[])
        _spend(self.user)
        self.assertEqual(self._stats(), (3, True))
        backfill.assert_called_once_with(self.user.id)

    def test_pending_titles_with_budget_left(self, _names, _backfill):
        self._watch(1, original_language=None)
        _spend(self.user, used=10)
        self.assertEqual(self._stats(), (1, False))

    def test_blank_runtimes_wait_and_are_counted(self, _names, backfill):
        """library-runtimes: a title waits for its runtime like for its genres."""
        self._watch(1)
        self._watch(2, runtime_minutes=0)  # entered as 0: an answer
        self._watch(3, runtime_minutes=None)
        self._watch(4, runtime_minutes=None, runtime_checked=True, metadata_checked_at=timezone.now())
        self.assertEqual(self._stats(), (1, False))  # 4 was asked, and TMDB has none
        backfill.assert_called_once_with(self.user.id)
        res = self.client.get("/api/stats/")
        self.assertEqual((res.data["runtimeMissing"], res.data["totalRuntimeMinutes"]), (2, 100))

    def test_pending_titles_without_a_budget_row(self, _names, _backfill):
        self._watch(1, release_year=None)
        self.assertEqual(self._stats(), (1, False))

    def test_nothing_pending_skips_the_budget_read(self, _names, backfill):
        self._watch(1)
        # Settled as unknown to TMDB: never waits for details.
        self._watch(2, genre_ids=[], metadata_settled=True)
        _spend(self.user)
        with patch.object(tmdb_budget, "spent_today") as spent:
            self.assertEqual(self._stats(), (0, False))
        spent.assert_not_called()
        backfill.assert_not_called()

    def test_no_tmdb_call(self, _names, _backfill):
        self._watch(1, original_language=None)
        _spend(self.user)
        with patch("userdata.tmdb_client._session.request") as tmdb:
            self._stats()
        tmdb.assert_not_called()


class RecommendationsBudgetTests(_Base):
    def _seed(self):
        # An account without seeds gets an empty answer (rec-seed-status).
        WatchedEntry.objects.create(user=self.user, media_id=900, media_type="movie", title="Seed", genre_ids=[18])

    def _note(self, url=FOR_YOU):
        res = self.client.get(url)
        self.assertEqual(res.status_code, 200)
        return res.data["detailsPending"], res.data["tmdbBudgetSpent"]

    def test_refresh_with_the_budget_spent_stores_the_count(self):
        for i in range(1, 5):
            WatchedEntry.objects.create(user=self.user, media_id=i, media_type="movie", title=f"M{i}", genre_ids=[18])
        # One title already has details; the other three can't be fetched today.
        TMDBMediaCache.objects.create(media_id=1, media_type="movie", genre_ids=[18])
        _spend(self.user)
        self._with(_tmdb_ok())
        with patch.object(recommendations.tmdb_client, "get_details_with_cast") as details:
            recommendations._refresh_cache(self.user)
        details.assert_not_called()
        self.assertEqual(UserRecommendationCache.objects.get(user=self.user).details_pending, 3)
        self.assertEqual(self._note(FOR_YOU), (3, True))
        self.assertEqual(self._note(PERSONALIZED), (3, True))

    def test_count_with_budget_left_shows_no_spent_flag(self):
        self._seed()
        UserRecommendationCache.objects.create(user=self.user, for_you_json=[_section("trending")], details_pending=7)
        _spend(self.user, used=5)
        self.assertEqual(self._note(), (7, False))

    def test_nothing_pending_skips_the_budget_read(self):
        self._seed()
        UserRecommendationCache.objects.create(user=self.user, for_you_json=[_section("trending")])
        _spend(self.user)
        with patch.object(tmdb_budget, "spent_today") as spent:
            self.assertEqual(self._note(), (0, False))
        spent.assert_not_called()

    def test_no_stored_result_answers_zero(self):
        self._seed()
        with patch.object(recommendations, "in_failure_backoff", return_value=True):
            res = self.client.get(FOR_YOU)
        self.assertEqual((res.data["status"], res.data["detailsPending"], res.data["tmdbBudgetSpent"]),
                         ("unavailable", 0, False))

    def test_kept_outage_keeps_the_stored_count(self):
        UserRecommendationCache.objects.create(
            user=self.user, for_you_json=[_section("a"), _section("b")], details_pending=4,
        )
        health = recommendations.FetchHealth()
        health.mark_failed()
        outcome = recommendations.save_recommendations(
            self.user, [_section("a")], [], health, details_pending=99,
        )
        self.assertEqual(outcome, recommendations.KEPT_OUTAGE)
        self.assertEqual(UserRecommendationCache.objects.get(user=self.user).details_pending, 4)

    def test_counting_never_starts_a_fill(self):
        WatchedEntry.objects.create(user=self.user, media_id=1, media_type="movie", title="M1", genre_ids=[18])
        data = recommendations.SeedData(self.user, recommendations.FetchHealth())
        with patch.object(recommendations, "_fill_media_cache") as fill:
            self.assertEqual(data.details_pending, 0)
        fill.assert_not_called()

    def test_answers_make_no_tmdb_call(self):
        self._seed()
        UserRecommendationCache.objects.create(user=self.user, for_you_json=[_section("trending")], details_pending=2)
        _spend(self.user)
        with patch("userdata.tmdb_client._session.request") as tmdb:
            self.assertEqual(self._note(), (2, True))
        tmdb.assert_not_called()



class FrontendBudgetDriftTests(TestCase):
    def test_the_for_you_note_names_the_real_daily_budget(self):
        source = (Path(__file__).resolve().parents[3] / "src/components/TmdbBudgetNote.tsx").read_text(encoding="utf-8")
        match = re.search(r"export const DAILY_TITLE_FETCHES = ([\d_]+);", source)
        self.assertIsNotNone(match, "TmdbBudgetNote.tsx must export DAILY_TITLE_FETCHES")
        self.assertEqual(int(match.group(1)), tmdb_budget.DAILY_TITLE_FETCHES)
