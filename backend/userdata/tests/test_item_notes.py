"""item-notes: a note on a watchlist entry or a list item."""
from django.contrib.auth.models import User
from django.core.cache import cache
from rest_framework import status
from rest_framework.test import APITestCase

from userdata.models import NOTE_MAX_LENGTH, UserList, UserListItem, WatchlistEntry

PASSWORD = "Xk9#mQ2vTz8p"


class NoteTestCase(APITestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.user = User.objects.create_user(username="nina", password=PASSWORD)
        self.other = User.objects.create_user(username="otto", password=PASSWORD)
        self.client.force_authenticate(user=self.user)


class WatchlistNoteTests(NoteTestCase):
    def setUp(self):
        super().setUp()
        self.entry = WatchlistEntry.objects.create(user=self.user, media_id=1, media_type="movie", title="Dune")
        self.url = f"/api/watchlist/{self.entry.id}/"

    def test_set_trim_and_clear(self):
        res = self.client.patch(self.url, {"note": "  watch with dad  "}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.json()["note"], "watch with dad")
        self.client.patch(self.url, {"note": "   "}, format="json")
        self.entry.refresh_from_db()
        self.assertEqual(self.entry.note, "")

    def test_too_long_is_refused_and_keeps_the_old_note(self):
        self.client.patch(self.url, {"note": "keep"}, format="json")
        res = self.client.patch(self.url, {"note": "x" * (NOTE_MAX_LENGTH + 1)}, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.entry.refresh_from_db()
        self.assertEqual(self.entry.note, "keep")
        ok = self.client.patch(self.url, {"note": "é" * NOTE_MAX_LENGTH}, format="json")
        self.assertEqual(ok.status_code, status.HTTP_200_OK)

    def test_a_note_patch_keeps_the_pin(self):
        self.client.patch(self.url, {"pinned": True}, format="json")
        self.client.patch(self.url, {"note": "n"}, format="json")
        self.entry.refresh_from_db()
        self.assertIsNotNone(self.entry.pinned_at)

    def test_other_users_entry_is_unreachable(self):
        theirs = WatchlistEntry.objects.create(user=self.other, media_id=2, media_type="movie", title="T")
        res = self.client.patch(f"/api/watchlist/{theirs.id}/", {"note": "mine"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)
        theirs.refresh_from_db()
        self.assertEqual(theirs.note, "")

    def test_listed_with_the_note(self):
        self.client.patch(self.url, {"note": "IMAX"}, format="json")
        rows = self.client.get("/api/watchlist/").json()["results"]
        self.assertEqual(rows[0]["note"], "IMAX")

    def test_bulk_sets_notes_only_on_new_entries(self):
        self.client.patch(self.url, {"note": "new"}, format="json")
        res = self.client.post("/api/watchlist/bulk/", {"mediaType": "movie", "entries": [
            {"mediaId": 1, "title": "Dune", "note": "old"},
            {"mediaId": 3, "title": "Heat", "note": "with Priya"},
        ]}, format="json")
        self.assertEqual((res.json()["added"], res.json()["skipped"]), (1, 1))
        self.assertEqual(WatchlistEntry.objects.get(user=self.user, media_id=1).note, "new")
        self.assertEqual(WatchlistEntry.objects.get(user=self.user, media_id=3).note, "with Priya")

    def test_bulk_refuses_a_long_note(self):
        res = self.client.post("/api/watchlist/bulk/", {"mediaType": "movie", "entries": [
            {"mediaId": 3, "title": "Heat", "note": "x" * (NOTE_MAX_LENGTH + 1)},
        ]}, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)


class ListItemNoteTests(NoteTestCase):
    def setUp(self):
        super().setUp()
        self.list = UserList.objects.create(user=self.user, name="Weekend")
        self.item = UserListItem.objects.create(user_list=self.list, media_id=1, media_type="movie", title="Alien")
        self.url = f"/api/lists/{self.list.id}/items/{self.item.id}/"

    def test_patch_sets_only_the_note(self):
        res = self.client.patch(self.url, {"note": "first one only", "title": "Changed"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.item.refresh_from_db()
        self.assertEqual((self.item.note, self.item.title), ("first one only", "Alien"))
        self.assertEqual(self.client.get("/api/lists/").json()["results"][0]["items"][0]["note"], "first one only")

    def test_note_is_required_and_bounded(self):
        for body in ({}, {"note": "x" * (NOTE_MAX_LENGTH + 1)}):
            with self.subTest(body=body):
                self.assertEqual(self.client.patch(self.url, body, format="json").status_code, 400)

    def test_other_users_list_is_unreachable(self):
        theirs = UserList.objects.create(user=self.other, name="Theirs")
        item = UserListItem.objects.create(user_list=theirs, media_id=1, media_type="movie", title="T")
        res = self.client.patch(f"/api/lists/{theirs.id}/items/{item.id}/", {"note": "x"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)
        # Another list's item through this user's list id.
        res = self.client.patch(f"/api/lists/{self.list.id}/items/{item.id}/", {"note": "x"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)

    def test_single_and_bulk_adds_take_a_note(self):
        res = self.client.post(f"/api/lists/{self.list.id}/items/", {
            "mediaId": 2, "mediaType": "movie", "title": "Aliens", "note": "director's cut",
        }, format="json")
        self.assertEqual(res.json()["note"], "director's cut")
        self.client.post(f"/api/lists/{self.list.id}/items/bulk/", {"mediaType": "movie", "entries": [
            {"mediaId": 1, "title": "Alien", "note": "ignored: already there"},
            {"mediaId": 3, "title": "Alien 3", "note": "skip?"},
        ]}, format="json")
        notes = dict(UserListItem.objects.filter(user_list=self.list).values_list("media_id", "note"))
        self.assertEqual(notes, {1: "", 2: "director's cut", 3: "skip?"})
