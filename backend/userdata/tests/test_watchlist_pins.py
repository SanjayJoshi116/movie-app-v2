"""watchlist-pins: pin/unpin through the watchlist PATCH, the 50-pin limit,
and pins through the bulk import."""
from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth.models import User
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from userdata import library_limits
from userdata.models import WatchlistEntry

PASSWORD = "Xk9#mQ2vTz8p"
PIN_LIMIT = library_limits.LIMITS["watchlist_pins"][0]


class WatchlistPinTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="pin", password=PASSWORD)
        self.client.force_authenticate(user=self.user)

    def _entry(self, media_id, user=None, pinned_at=None):
        return WatchlistEntry.objects.create(
            user=user or self.user, media_id=media_id, media_type="movie", title=f"T{media_id}", pinned_at=pinned_at,
        )

    def _pin(self, entry, pinned=True):
        return self.client.patch(f"/api/watchlist/{entry.pk}/", {"pinned": pinned}, format="json")

    def test_pin_and_unpin(self):
        entry = self._entry(1)
        res = self._pin(entry)
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIsNotNone(res.data["pinnedAt"])
        self.assertNotIn("pinned", res.data)
        entry.refresh_from_db()
        self.assertIsNotNone(entry.pinned_at)

        res = self._pin(entry, False)
        self.assertIsNone(res.data["pinnedAt"])
        entry.refresh_from_db()
        self.assertIsNone(entry.pinned_at)

    def test_list_answer_carries_pinned_at(self):
        self._entry(1, pinned_at=timezone.now())
        self._entry(2)
        rows = self.client.get("/api/watchlist/").data["results"]
        self.assertEqual(sorted(r["pinnedAt"] is None for r in rows), [False, True])

    def test_repin_keeps_the_pin_time(self):
        when = timezone.now() - timedelta(days=3)
        entry = self._entry(1, pinned_at=when)
        self._pin(entry)
        entry.refresh_from_db()
        self.assertEqual(entry.pinned_at, when)

    def test_pin_saves_only_the_pin(self):
        entry = self._entry(1)
        WatchlistEntry.objects.filter(pk=entry.pk).update(title="Changed elsewhere")
        self._pin(entry)
        entry.refresh_from_db()
        self.assertEqual(entry.title, "Changed elsewhere")

    def test_limit(self):
        now = timezone.now()
        for media_id in range(1, PIN_LIMIT + 1):
            self._entry(media_id, pinned_at=now)
        extra = self._entry(999)
        res = self._pin(extra)
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn(f"{PIN_LIMIT}", str(res.data))
        extra.refresh_from_db()
        self.assertIsNone(extra.pinned_at)
        # Unpinning is always allowed, and frees a pin.
        pinned = WatchlistEntry.objects.filter(user=self.user, media_id=1).get()
        self.assertEqual(self._pin(pinned, False).status_code, status.HTTP_200_OK)
        self.assertEqual(self._pin(extra).status_code, status.HTTP_200_OK)

    def test_pinning_counts_under_the_pin_lock(self):
        entry = self._entry(1)
        taken = []
        real_room = library_limits.room

        def recording_room(collection, user_id, queryset):
            taken.append((collection, user_id))
            return real_room(collection, user_id, queryset)

        with patch("userdata.library_limits.room", recording_room):
            self._pin(entry)
        self.assertEqual(taken, [("watchlist_pins", self.user.id)])

    def test_other_users_pins_dont_count_and_cant_be_changed(self):
        other = User.objects.create_user(username="other", password=PASSWORD)
        now = timezone.now()
        for media_id in range(1, PIN_LIMIT + 1):
            self._entry(media_id, user=other, pinned_at=now)
        self.assertEqual(self._pin(self._entry(1)).status_code, status.HTTP_200_OK)
        self.assertEqual(self._pin(WatchlistEntry.objects.get(user=other, media_id=2), False).status_code, 404)

    def test_removed_title_comes_back_unpinned(self):
        entry = self._entry(1, pinned_at=timezone.now())
        self.client.delete(f"/api/watchlist/{entry.pk}/")
        res = self.client.post("/api/watchlist/", {"mediaId": 1, "mediaType": "movie", "title": "T1"}, format="json")
        self.assertIsNone(res.data["pinnedAt"])

    def test_clear_removes_pins(self):
        self._entry(1, pinned_at=timezone.now())
        self.client.delete("/api/watchlist/clear/")
        self.assertFalse(WatchlistEntry.objects.filter(user=self.user, pinned_at__isnull=False).exists())


class BulkPinTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="bulkpin", password=PASSWORD)
        self.client.force_authenticate(user=self.user)

    def _bulk(self, entries):
        return self.client.post("/api/watchlist/bulk/", {"entries": entries}, format="json")

    def test_round_trip_keeps_pin_times(self):
        res = self._bulk([
            {"mediaId": 1, "title": "A", "pinnedAt": "2024-03-04T10:00:00Z"},
            {"mediaId": 2, "title": "B"},
        ])
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["added"], 2)
        self.assertEqual(res.data.get("pinsDropped", 0), 0)
        pinned = WatchlistEntry.objects.get(user=self.user, media_id=1).pinned_at
        self.assertEqual(pinned.isoformat(), "2024-03-04T10:00:00+00:00")
        self.assertIsNone(WatchlistEntry.objects.get(user=self.user, media_id=2).pinned_at)

    def test_future_pin_is_refused(self):
        future = (timezone.now() + timedelta(days=1)).isoformat()
        self.assertEqual(self._bulk([{"mediaId": 1, "title": "A", "pinnedAt": future}]).status_code, 400)

    def test_never_pins_past_the_limit(self):
        now = timezone.now()
        for media_id in range(1, PIN_LIMIT - 1):  # 48 pins
            WatchlistEntry.objects.create(
                user=self.user, media_id=media_id, media_type="movie", title="x", pinned_at=now,
            )
        entries = [
            {"mediaId": 100 + i, "title": f"N{i}", "pinnedAt": f"2024-01-0{i + 1}T00:00:00Z"} for i in range(5)
        ]
        res = self._bulk(entries)
        self.assertEqual(res.data["added"], 5)
        self.assertEqual(res.data["pinsDropped"], 3)
        kept = WatchlistEntry.objects.filter(user=self.user, media_id__gte=100, pinned_at__isnull=False)
        # The oldest restored pins keep their place.
        self.assertEqual(sorted(kept.values_list("media_id", flat=True)), [100, 101])
        self.assertEqual(WatchlistEntry.objects.filter(user=self.user, pinned_at__isnull=False).count(), PIN_LIMIT)

    def test_existing_entry_keeps_its_pin(self):
        entry = WatchlistEntry.objects.create(user=self.user, media_id=1, media_type="movie", title="A")
        res = self._bulk([{"mediaId": 1, "title": "A", "pinnedAt": "2024-03-04T10:00:00Z"}])
        self.assertEqual(res.data["skipped"], 1)
        entry.refresh_from_db()
        self.assertIsNone(entry.pinned_at)

    def test_list_items_take_no_pin(self):
        lst = self.client.post("/api/lists/", {"name": "L"}, format="json").data
        res = self.client.post(
            f"/api/lists/{lst['id']}/items/bulk/",
            {"entries": [{"mediaId": 1, "title": "A", "pinnedAt": "2024-03-04T10:00:00Z"}]}, format="json",
        )
        # Unknown fields are ignored by the list items' serializer.
        self.assertEqual(res.status_code, status.HTTP_200_OK)
