"""rec-seed-status: the server counts what recommendations are built from, and
an account with nothing to build from gets an empty, ready answer."""
from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth.models import User
from django.utils import timezone
from rest_framework.test import APITestCase

from userdata import recommendations
from userdata.models import AbandonedEntry, RatingEntry, UserRecommendationCache, WatchedEntry

URLS = ("/api/recommendations/for-you/", "/api/recommendations/personalized/")
EMPTY = {"status": "ready", "sections": [], "seedCount": 0, "detailsPending": 0, "tmdbBudgetSpent": False}
SECTION = {"key": "trending", "label": "Trending This Week", "items": []}


@patch("userdata.recommendations._spawn_refresh")  # never start a real background thread
class SeedCountTests(APITestCase):
    def setUp(self):
        recommendations._computing_users.clear()
        self.addCleanup(recommendations._computing_users.clear)
        self.user = User.objects.create_user(username="seeds", password="Xk9#mQ2vTz8p")
        self.client.force_authenticate(user=self.user)

    def _watch(self, media_id, media_type="movie"):
        WatchedEntry.objects.create(user=self.user, media_id=media_id, media_type=media_type, title=f"W{media_id}")

    def _rate(self, media_id, score, media_type="movie"):
        RatingEntry.objects.create(
            user=self.user, media_id=media_id, media_type=media_type, title=f"R{media_id}", user_rating=score,
        )

    def _shelve(self, media_id, media_type="movie"):
        AbandonedEntry.objects.create(user=self.user, media_id=media_id, media_type=media_type, title=f"A{media_id}")

    def test_count_matches_the_compute_seeds(self, _spawn):
        self._watch(1)
        self._watch(2, "tv")
        self._rate(1, 9)          # watched and rated: one watched seed
        self._rate(3, 8)          # rated only, liked: a seed
        self._rate(4, 4)          # rated only, not liked: no seed
        self._rate(5, 9)          # liked but on the shelf: no seed
        self._shelve(5)
        self._rate(2, 9)          # same id as watched tv 2, but a movie: a seed
        self._shelve(6)           # shelf alone seeds nothing
        other = User.objects.create_user(username="other", password="Xk9#mQ2vTz8p")
        WatchedEntry.objects.create(user=other, media_id=7, media_type="movie", title="Other")
        seeds = recommendations.SeedData(self.user, recommendations.FetchHealth()).seeds
        self.assertEqual(recommendations.seed_count(self.user), len(seeds))
        self.assertEqual(recommendations.seed_count(self.user), 4)

    def test_new_account_is_ready_and_empty_without_a_refresh(self, spawn):
        for url in URLS:
            with self.subTest(url=url):
                self.assertEqual(self.client.get(url).data, EMPTY)
        spawn.assert_not_called()

    def test_low_ratings_only_count_as_no_seeds(self, spawn):
        self._rate(3, 4)
        self.assertEqual(self.client.get(URLS[0]).data, EMPTY)
        spawn.assert_not_called()

    def test_a_row_stored_before_a_clear_is_not_served(self, spawn):
        row = UserRecommendationCache.objects.create(
            user=self.user, for_you_json=[SECTION], personalized_json=[SECTION],
        )
        UserRecommendationCache.objects.filter(pk=row.pk).update(computed_at=timezone.now() - timedelta(days=2))
        for url in URLS:
            with self.subTest(url=url):
                self.assertEqual(self.client.get(url).data, EMPTY)
        spawn.assert_not_called()

    def test_every_answer_carries_the_count(self, _spawn):
        self._watch(1)
        self._watch(2)
        self._rate(3, 7)
        UserRecommendationCache.objects.create(user=self.user, for_you_json=[SECTION], personalized_json=[SECTION])
        for url in URLS:
            with self.subTest(url=url):
                res = self.client.get(url)
                self.assertEqual((res.data["status"], res.data["seedCount"]), ("ready", 3))
