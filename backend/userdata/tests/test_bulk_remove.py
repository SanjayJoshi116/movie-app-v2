from unittest.mock import patch

from django.contrib.auth.models import User
from rest_framework import status
from rest_framework.test import APITestCase

from userdata.models import RatingEntry, UserList, UserListItem, WatchedEntry, WatchlistEntry

PASSWORD = "Xk9#mQ2vTz8p"


def _items(*ids, media_type="movie"):
    return {"items": [{"mediaId": i, "mediaType": media_type} for i in ids]}


class BulkRemoveTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="pat", password=PASSWORD)
        self.other = User.objects.create_user(username="sam", password=PASSWORD)
        self.client.force_authenticate(user=self.user)
        for owner in (self.user, self.other):
            WatchlistEntry.objects.bulk_create(
                [WatchlistEntry(user=owner, media_id=i, media_type="movie", title="w") for i in range(1, 6)]
            )
            WatchedEntry.objects.bulk_create(
                [WatchedEntry(user=owner, media_id=i, media_type="movie", title="w") for i in range(1, 6)]
            )
            RatingEntry.objects.create(user=owner, media_id=1, media_type="movie", title="r", user_rating=7)
        self.list = UserList.objects.create(user=self.user, name="Mine")
        self.other_list = UserList.objects.create(user=self.other, name="Theirs")
        for lst in (self.list, self.other_list):
            UserListItem.objects.bulk_create(
                [UserListItem(user_list=lst, media_id=i, media_type="movie", title="l") for i in range(1, 6)]
            )

    def test_watchlist_removes_only_named_titles_of_this_user(self):
        res = self.client.post("/api/watchlist/bulk-remove/", _items(1, 2, 99), format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data, {"removed": 2})
        self.assertEqual(
            sorted(WatchlistEntry.objects.filter(user=self.user).values_list("media_id", flat=True)), [3, 4, 5]
        )
        self.assertEqual(WatchlistEntry.objects.filter(user=self.other).count(), 5)
        # Other collections untouched.
        self.assertEqual(WatchedEntry.objects.filter(user=self.user).count(), 5)
        self.assertEqual(self.list.items.count(), 5)
        self.assertTrue(RatingEntry.objects.filter(user=self.user, media_id=1).exists())

    def test_type_is_part_of_the_identity(self):
        res = self.client.post("/api/watchlist/bulk-remove/", _items(1, media_type="tv"), format="json")
        self.assertEqual(res.data, {"removed": 0})

    def test_watched_schedules_one_refresh(self):
        with patch("userdata.watched_views.schedule_refresh") as scheduled:
            res = self.client.post("/api/watched/bulk-remove/", _items(1, 2, 3), format="json")
        self.assertEqual(res.data, {"removed": 3})
        scheduled.assert_called_once_with(self.user.id)
        self.assertEqual(WatchedEntry.objects.filter(user=self.user).count(), 2)
        self.assertEqual(WatchedEntry.objects.filter(user=self.other).count(), 5)

    def test_watched_nothing_removed_schedules_nothing(self):
        with patch("userdata.watched_views.schedule_refresh") as scheduled:
            res = self.client.post("/api/watched/bulk-remove/", _items(99), format="json")
        self.assertEqual(res.data, {"removed": 0})
        scheduled.assert_not_called()

    def test_watched_rows_fire_no_per_row_signal(self):
        with patch("userdata.signals.schedule_refresh") as per_row:
            self.client.post("/api/watched/bulk-remove/", _items(1, 2, 3), format="json")
        per_row.assert_not_called()

    def test_list_items(self):
        res = self.client.post(f"/api/lists/{self.list.id}/items/bulk-remove/", _items(4, 5), format="json")
        self.assertEqual(res.data, {"removed": 2})
        self.assertEqual(self.list.items.count(), 3)
        self.assertEqual(self.other_list.items.count(), 5)

    def test_another_users_list_is_404(self):
        res = self.client.post(f"/api/lists/{self.other_list.id}/items/bulk-remove/", _items(1), format="json")
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.other_list.items.count(), 5)

    def test_empty_list_removes_nothing(self):
        res = self.client.post("/api/watchlist/bulk-remove/", {"items": []}, format="json")
        self.assertEqual(res.data, {"removed": 0})

    def test_bad_bodies(self):
        for body in (
            [{"mediaId": 1, "mediaType": "movie"}],
            {"items": "nope"},
            {"items": [1, 2]},
            {"items": [{"mediaId": 0, "mediaType": "movie"}]},
            {"items": [{"mediaId": 1, "mediaType": "game"}]},
            {"items": [{"mediaId": 2_147_483_648, "mediaType": "movie"}]},
            {"items": [{"mediaId": i, "mediaType": "movie"} for i in range(1, 502)]},
        ):
            for url in ("/api/watchlist/bulk-remove/", "/api/watched/bulk-remove/",
                        f"/api/lists/{self.list.id}/items/bulk-remove/"):
                res = self.client.post(url, body, format="json")
                self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST, (url, str(body)[:60]))
        self.assertEqual(WatchlistEntry.objects.filter(user=self.user).count(), 5)
        self.assertEqual(WatchedEntry.objects.filter(user=self.user).count(), 5)
        self.assertEqual(self.list.items.count(), 5)

    def test_500_is_accepted(self):
        res = self.client.post(
            "/api/watchlist/bulk-remove/", {"items": [{"mediaId": i, "mediaType": "movie"} for i in range(1, 501)]},
            format="json",
        )
        self.assertEqual(res.data, {"removed": 5})

    def test_requires_auth(self):
        self.client.force_authenticate(user=None)
        res = self.client.post("/api/watchlist/bulk-remove/", _items(1), format="json")
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)
