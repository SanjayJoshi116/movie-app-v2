"""did-not-finish: the "Didn't finish" shelf, its limit, and its exclusion
with the watched history."""
from unittest.mock import patch

from django.contrib.auth.models import User
from rest_framework import status
from rest_framework.test import APITestCase

from userdata import library_limits
from userdata.models import AbandonedEntry, WatchedEntry

PASSWORD = "Xk9#mQ2vTz8p"
URL = "/api/abandoned/"
FIGHT_CLUB = {"mediaId": 550, "mediaType": "movie", "title": "Fight Club", "posterPath": "/fc.jpg", "voteAverage": 8.4}


class AbandonedTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="quit", password=PASSWORD)
        self.other = User.objects.create_user(username="other", password=PASSWORD)
        self.client.force_authenticate(user=self.user)

    def test_add_list_delete(self):
        res = self.client.post(URL, FIGHT_CLUB, format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data["title"], "Fight Club")
        self.assertIsNotNone(res.data["abandonedAt"])
        # A repeat add comes back as is.
        self.assertEqual(self.client.post(URL, FIGHT_CLUB, format="json").status_code, status.HTTP_200_OK)

        rows = self.client.get(URL).data["results"]
        self.assertEqual([r["mediaId"] for r in rows], [550])

        self.assertEqual(self.client.delete(f"{URL}{rows[0]['id']}/").status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(AbandonedEntry.objects.filter(user=self.user).exists())

    def test_bad_input(self):
        for body in ({**FIGHT_CLUB, "mediaType": "game"}, {**FIGHT_CLUB, "mediaId": 0},
                     {**FIGHT_CLUB, "voteAverage": "NaN"}, {**FIGHT_CLUB, "title": "x" * 501}, ["nope"]):
            self.assertEqual(self.client.post(URL, body, format="json").status_code, 400, body)

    def test_watched_title_is_refused(self):
        WatchedEntry.objects.create(user=self.user, media_id=550, media_type="movie", title="Fight Club")
        res = self.client.post(URL, FIGHT_CLUB, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("watched", str(res.data))
        self.assertFalse(AbandonedEntry.objects.exists())

    def test_marking_watched_takes_it_off_the_shelf(self):
        self.client.post(URL, FIGHT_CLUB, format="json")
        res = self.client.post("/api/watched/", FIGHT_CLUB, format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertFalse(AbandonedEntry.objects.filter(user=self.user).exists())

    def test_bulk_watched_takes_titles_off_the_shelf(self):
        for media_id in (1, 2):
            AbandonedEntry.objects.create(user=self.user, media_id=media_id, media_type="movie", title="a")
        AbandonedEntry.objects.create(user=self.other, media_id=1, media_type="movie", title="a")
        res = self.client.post("/api/watched/bulk/", {"entries": [{"mediaId": 1, "title": "A"}]}, format="json")
        self.assertEqual(res.data["added"], 1)
        self.assertEqual(list(AbandonedEntry.objects.filter(user=self.user).values_list("media_id", flat=True)), [2])
        self.assertTrue(AbandonedEntry.objects.filter(user=self.other, media_id=1).exists())

    def test_every_add_path_takes_the_shelf_lock(self):
        # Shelf adds and watched adds serialize on one per-user lock, so a
        # race can't leave a title both watched and shelved.
        calls = [
            (URL, FIGHT_CLUB),
            (f"{URL}bulk/", {"entries": [{"mediaId": 2, "mediaType": "movie", "title": "B"}]}),
            ("/api/watched/", {**FIGHT_CLUB, "mediaId": 3}),
            ("/api/watched/bulk/", {"entries": [{"mediaId": 4, "mediaType": "movie", "title": "D"}]}),
        ]
        for url, body in calls:
            with self.subTest(url=url), patch("userdata.abandoned_views.shelf_lock") as lock:
                res = self.client.post(url, body, format="json")
                self.assertLess(res.status_code, 300, res.data)
                lock.assert_called_with(self.user.id)

    def test_repeat_shelf_add_skips_the_locks(self):
        self.client.post(URL, FIGHT_CLUB, format="json")
        with patch("userdata.abandoned_views.shelf_lock") as lock:
            self.assertEqual(self.client.post(URL, FIGHT_CLUB, format="json").status_code, status.HTTP_200_OK)
        lock.assert_not_called()

    def test_bulk_skips_watched_titles_and_keeps_times(self):
        WatchedEntry.objects.create(user=self.user, media_id=1, media_type="movie", title="w")
        res = self.client.post(URL + "bulk/", {"entries": [
            {"mediaId": 1, "title": "W"},
            {"mediaId": 2, "title": "B", "abandonedAt": "2024-03-04T10:00:00Z"},
            {"mediaId": 2, "mediaType": "tv", "title": "C"},
        ]}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual((res.data["added"], res.data["skipped"]), (2, 1))
        row = AbandonedEntry.objects.get(user=self.user, media_id=2, media_type="movie")
        self.assertEqual(row.abandoned_at.isoformat(), "2024-03-04T10:00:00+00:00")
        self.assertFalse(AbandonedEntry.objects.filter(user=self.user, media_id=1).exists())

    def test_limit(self):
        one = {"abandoned": (1, "Your Didn't finish shelf is limited to {:,} titles.")}
        with patch.dict(library_limits.LIMITS, one):
            self.client.post(URL, FIGHT_CLUB, format="json")
            res = self.client.post(URL, {**FIGHT_CLUB, "mediaId": 551}, format="json")
            self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
            self.assertIn("limited to 1", str(res.data))
            bulk = self.client.post(URL + "bulk/", {"entries": [{"mediaId": 9, "title": "x"}]}, format="json")
            self.assertEqual(bulk.data["overLimit"], 1)

    def test_other_users_rows_are_private(self):
        theirs = AbandonedEntry.objects.create(user=self.other, media_id=7, media_type="movie", title="t")
        self.assertEqual(self.client.get(URL).data["results"], [])
        self.assertEqual(self.client.delete(f"{URL}{theirs.pk}/").status_code, status.HTTP_404_NOT_FOUND)

    def test_writes_schedule_a_refresh(self):
        with patch("userdata.signals.schedule_refresh") as refresh:
            res = self.client.post(URL, FIGHT_CLUB, format="json")
            self.client.delete(f"{URL}{res.data['id']}/")
        self.assertEqual(refresh.call_count, 2)
        with patch("userdata.abandoned_views.schedule_refresh") as refresh:
            self.client.post(URL + "bulk/", {"entries": [{"mediaId": 3, "title": "x"}]}, format="json")
        refresh.assert_called_once_with(self.user.id)

    def test_needs_sign_in(self):
        self.client.force_authenticate(user=None)
        self.assertEqual(self.client.get(URL).status_code, status.HTTP_401_UNAUTHORIZED)
