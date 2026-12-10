"""dismiss-recommendations: dismissing titles, their limit, and their exclusion
from both recommendation computes and from stored sections when served."""
from unittest.mock import patch

from django.contrib.auth.models import User
from rest_framework import status
from rest_framework.test import APITestCase

from userdata import library_limits, recommendations
from userdata.models import DismissedRecommendation, UserRecommendationCache, WatchedEntry

URL = "/api/recommendations/dismissed/"


class DismissApiTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="dismiss", password="Xk9#mQ2vTz8p")
        self.client.force_authenticate(user=self.user)

    def _dismiss(self, media_id=1, media_type="movie", title="Meh"):
        return self.client.post(URL, {"mediaId": media_id, "mediaType": media_type, "title": title}, format="json")

    def test_dismiss_list_undo(self):
        self.assertEqual(self._dismiss().status_code, status.HTTP_201_CREATED)
        self._dismiss(2, "tv", "Nope")
        listed = self.client.get(URL).data["results"]
        self.assertEqual([(d["mediaId"], d["mediaType"], d["title"]) for d in listed],
                         [(2, "tv", "Nope"), (1, "movie", "Meh")])
        self.assertEqual(self.client.delete(f"{URL}movie/1/").status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(self.client.delete(f"{URL}movie/1/").status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.client.delete(f"{URL}book/2/").status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual([d["mediaId"] for d in self.client.get(URL).data["results"]], [2])

    def test_repeat_dismiss_is_one_entry(self):
        self._dismiss()
        self.assertEqual(self._dismiss().status_code, status.HTTP_200_OK)
        self.assertEqual(DismissedRecommendation.objects.filter(user=self.user).count(), 1)

    def test_bad_input_is_refused(self):
        for body in ({"mediaId": 0, "mediaType": "movie"}, {"mediaId": 1, "mediaType": "book"},
                     {"mediaId": 1, "mediaType": "movie", "title": "x" * 501}, ["nope"]):
            self.assertEqual(self.client.post(URL, body, format="json").status_code, status.HTTP_400_BAD_REQUEST, body)

    def test_the_real_limit_is_5000(self):
        self.assertEqual(library_limits.LIMITS["dismissed"][0], 5_000)

    @patch.dict(library_limits.LIMITS, {"dismissed": (2, "You can hide at most {:,} titles from For You.")})
    def test_limit(self):
        self._dismiss(1)
        self._dismiss(2)
        res = self._dismiss(3)
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("2", str(res.data))
        self.assertEqual(self._dismiss(1).status_code, status.HTTP_200_OK)  # an existing one is never refused

    def test_isolation(self):
        other = User.objects.create_user(username="other", password="Xk9#mQ2vTz8p")
        DismissedRecommendation.objects.create(user=other, media_id=5, media_type="movie", title="Theirs")
        self.assertEqual(self.client.get(URL).data["results"], [])
        self.assertEqual(self.client.delete(f"{URL}movie/5/").status_code, status.HTTP_404_NOT_FOUND)
        self.assertTrue(DismissedRecommendation.objects.filter(user=other).exists())

    def test_bulk_round_trip(self):
        res = self.client.post(f"{URL}bulk/", {"entries": [
            {"mediaId": 1, "mediaType": "movie", "title": "A", "dismissedAt": "2024-01-02T10:00:00Z"},
            {"mediaId": 2, "mediaType": "tv", "title": "B"},
            {"mediaId": 1, "mediaType": "movie", "title": "A again"},
        ]}, format="json")
        self.assertEqual(res.data, {"added": 2, "skipped": 1, "ignored": 0, "overLimit": 0})
        first = DismissedRecommendation.objects.get(user=self.user, media_id=1)
        self.assertEqual(first.dismissed_at.isoformat().replace("+00:00", "Z"), "2024-01-02T10:00:00Z")

    def test_dismissing_schedules_no_refresh(self):
        with patch.object(recommendations, "request_refresh") as refresh, \
                self.captureOnCommitCallbacks(execute=True):
            self._dismiss()
            self.client.delete(f"{URL}movie/1/")
            self.client.post(f"{URL}bulk/", {"entries": [{"mediaId": 3, "mediaType": "movie", "title": "C"}]},
                             format="json")
        refresh.assert_not_called()


class DismissExclusionTests(APITestCase):
    def setUp(self):
        recommendations._computing_users.clear()
        self.addCleanup(recommendations._computing_users.clear)
        self.user = User.objects.create_user(username="dexcl", password="Xk9#mQ2vTz8p")
        self.client.force_authenticate(user=self.user)
        WatchedEntry.objects.create(user=self.user, media_id=1, media_type="movie", title="Seed")

    def test_both_computes_exclude_dismissed_titles(self):
        DismissedRecommendation.objects.create(user=self.user, media_id=42, media_type="tv", title="X")
        data = recommendations.SeedData(self.user, recommendations.FetchHealth())
        self.assertIn((42, "tv"), data.excluded_keys)
        self.assertNotIn((42, "movie"), data.excluded_keys)

    @patch("userdata.recommendations._spawn_refresh")
    def test_a_title_dismissed_after_the_compute_is_not_served(self, _spawn):
        UserRecommendationCache.objects.create(
            user=self.user,
            for_you_json=[{"key": "a", "label": "A", "items": [{"id": 5, "type": "movie"}, {"id": 6, "type": "movie"}]},
                          {"key": "b", "label": "B", "items": [{"id": 7, "type": "tv"}]}],
            personalized_json=[{"key": "c", "label": "C", "items": [{"id": 7, "type": "tv"}]}],
        )
        self.client.post(URL, {"mediaId": 5, "mediaType": "movie", "title": "X"}, format="json")
        self.client.post(URL, {"mediaId": 7, "mediaType": "tv", "title": "Y"}, format="json")
        self.assertEqual(self.client.get("/api/recommendations/for-you/").data["sections"],
                         [{"key": "a", "label": "A", "items": [{"id": 6, "type": "movie"}]}])
        self.assertEqual(self.client.get("/api/recommendations/personalized/").data["sections"], [])
        # Undo: the title is served again from the same stored row.
        self.client.delete(f"{URL}movie/5/")
        items = self.client.get("/api/recommendations/for-you/").data["sections"][0]["items"]
        self.assertEqual([i["id"] for i in items], [5, 6])
