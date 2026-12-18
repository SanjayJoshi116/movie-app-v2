"""follow-suggestions: people from watched titles' saved cast, and hiding them."""
from unittest.mock import patch

from django.contrib.auth.models import User
from django.core.cache import cache
from rest_framework import status
from rest_framework.test import APITestCase

from userdata import library_limits
from userdata.models import FollowedPerson, HiddenSuggestion, RatingEntry, TMDBMediaCache, WatchedEntry
from userdata.suggestion_views import SUGGEST_MAX, SUGGEST_MIN_TITLES, _cast_people

URL = "/api/follow-suggestions/"
HIDDEN = "/api/follow-suggestions/hidden/"
PASSWORD = "Xk9#mQ2vTz8p"


def _cast(*people):
    """top_cast entries for (id, name) or (id, name, path)."""
    return [{"id": p[0], "name": p[1], "profile_path": p[2] if len(p) > 2 else None} for p in people]


class SuggestionTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.user = User.objects.create_user(username="sam", password=PASSWORD)
        self.client.force_authenticate(user=self.user)
        self.next_id = 1

    def _title(self, top_cast, *, watched=True, user=None, media_type="movie"):
        media_id = self.next_id
        self.next_id += 1
        TMDBMediaCache.objects.create(media_id=media_id, media_type=media_type, top_cast=top_cast)
        if watched:
            WatchedEntry.objects.create(user=user or self.user, media_id=media_id, media_type=media_type, title="t")
        return media_id

    def _get(self):
        res = self.client.get(URL)
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        return res.json()

    def test_counts_watched_titles_from_the_threshold(self):
        for _ in range(SUGGEST_MIN_TITLES):
            self._title(_cast((10, "Ten", "/ten.jpg"), (11, "Eleven")))
        self._title(_cast((10, "Ten")))
        self._title(_cast((12, "Twelve")))
        self.assertEqual(self._get(), [
            {"personId": 10, "name": "Ten", "profilePath": "/ten.jpg", "count": SUGGEST_MIN_TITLES + 1},
            {"personId": 11, "name": "Eleven", "profilePath": None, "count": SUGGEST_MIN_TITLES},
        ])

    def test_a_title_counts_once_per_person(self):
        for _ in range(SUGGEST_MIN_TITLES - 1):
            self._title(_cast((10, "Ten"), (10, "Ten")))
        self.assertEqual(self._get(), [])

    def test_only_this_users_watched_titles_count(self):
        other = User.objects.create_user(username="other", password=PASSWORD)
        for _ in range(SUGGEST_MIN_TITLES):
            self._title(_cast((10, "Ten")), user=other)
        for _ in range(SUGGEST_MIN_TITLES):
            media_id = self._title(_cast((11, "Eleven")), watched=False)
            RatingEntry.objects.create(user=self.user, media_id=media_id, media_type="movie", title="r", user_rating=8)
        self.assertEqual(self._get(), [])

    def test_followed_and_hidden_people_are_left_out(self):
        for _ in range(SUGGEST_MIN_TITLES):
            self._title(_cast((10, "Ten"), (11, "Eleven"), (12, "Twelve")))
        FollowedPerson.objects.create(user=self.user, person_id=10, name="Ten")
        HiddenSuggestion.objects.create(user=self.user, person_id=11, name="Eleven")
        self.assertEqual([s["personId"] for s in self._get()], [12])

    def test_capped_and_ties_ordered_by_name(self):
        people = [(100 + i, f"Person {chr(90 - i)}") for i in range(SUGGEST_MAX + 5)]
        for start in range(0, len(people), 3):
            for _ in range(SUGGEST_MIN_TITLES):
                self._title(_cast(*people[start:start + 3]))
        names = [s["name"] for s in self._get()]
        self.assertEqual(len(names), SUGGEST_MAX)
        self.assertEqual(names, sorted(names, key=str.casefold))

    def test_malformed_cast_entries_are_skipped(self):
        for _ in range(SUGGEST_MIN_TITLES):
            self._title([{"id": 10, "name": "Ten"}, {"id": "x", "name": "Bad"}, {"name": "No id"}, "junk", {"id": 0}])
        self.assertEqual(self._get(), [{"personId": 10, "name": "Ten", "profilePath": None, "count": 3}])

    def test_the_newest_photo_wins_and_old_rows_without_one_keep_it(self):
        self._title(_cast((10, "Ten", "/old.jpg")))
        self._title(_cast((10, "Ten", "/new.jpg")))
        self._title([{"id": 10, "name": "Ten"}])  # saved before photo paths were kept
        self.assertEqual(self._get()[0]["profilePath"], "/new.jpg")

    def test_the_cast_is_counted_again_only_when_it_or_the_watched_titles_change(self):
        for _ in range(SUGGEST_MIN_TITLES):
            last = self._title(_cast((10, "Ten"), (11, "Eleven")))
        with patch("userdata.suggestion_views._cast_people", wraps=_cast_people) as counted:
            self._get()
            counted.reset_mock()
            # A hide applies at once, without a recount.
            HiddenSuggestion.objects.create(user=self.user, person_id=11, name="Eleven")
            self.assertEqual([s["personId"] for s in self._get()], [10])
            counted.assert_not_called()
            # The last title's cast is saved again, without Ten.
            row = TMDBMediaCache.objects.get(media_id=last)
            row.top_cast = []
            row.save()
            self.assertEqual(self._get(), [])
            self._title(_cast((10, "Ten")))
            self.assertEqual([s["count"] for s in self._get()], [SUGGEST_MIN_TITLES])
            WatchedEntry.objects.filter(media_id=last - 1).delete()
            self.assertEqual(self._get(), [])

    def test_needs_sign_in(self):
        self.client.force_authenticate(user=None)
        self.assertEqual(self.client.get(URL).status_code, status.HTTP_401_UNAUTHORIZED)


class HiddenSuggestionTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.user = User.objects.create_user(username="sam", password=PASSWORD)
        self.other = User.objects.create_user(username="otto", password=PASSWORD)
        self.client.force_authenticate(user=self.user)

    def test_hide_list_and_restore(self):
        res = self.client.post(HIDDEN, {"personId": 10, "name": "Ten"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        again = self.client.post(HIDDEN, {"personId": 10, "name": "Ten"}, format="json")
        self.assertEqual(again.status_code, status.HTTP_200_OK)
        listed = self.client.get(HIDDEN).json()["results"]
        self.assertEqual([(r["personId"], r["name"]) for r in listed], [(10, "Ten")])
        self.assertEqual(self.client.delete(f"{HIDDEN}10/").status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(HiddenSuggestion.objects.filter(user=self.user).exists())

    def test_input_is_bounded(self):
        for body in ({"personId": 0}, {"personId": 2**31}, {"personId": 1, "name": "x" * 501}, {}):
            with self.subTest(body=body):
                res = self.client.post(HIDDEN, body, format="json")
                self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_other_users_rows_are_unreachable(self):
        HiddenSuggestion.objects.create(user=self.other, person_id=10, name="Ten")
        self.assertEqual(self.client.get(HIDDEN).json()["results"], [])
        self.client.delete(f"{HIDDEN}10/")
        self.assertTrue(HiddenSuggestion.objects.filter(user=self.other, person_id=10).exists())

    @patch.dict(library_limits.LIMITS, {"hidden_people": (2, library_limits.LIMITS["hidden_people"][1])})
    def test_limit(self):
        for pid in (1, 2):
            self.client.post(HIDDEN, {"personId": pid, "name": "p"}, format="json")
        res = self.client.post(HIDDEN, {"personId": 3, "name": "p"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("2", res.json()["detail"])

    def test_bulk_restore_keeps_hidden_time_and_skips_existing(self):
        HiddenSuggestion.objects.create(user=self.user, person_id=10, name="Ten")
        res = self.client.post(f"{HIDDEN}bulk/", {"entries": [
            {"personId": 10, "name": "Ten", "hiddenAt": "2025-01-02T03:04:05Z"},
            {"personId": 11, "name": "Eleven", "hiddenAt": "2025-01-02T03:04:05Z"},
        ]}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual((res.json()["added"], res.json()["skipped"]), (1, 1))
        row = HiddenSuggestion.objects.get(user=self.user, person_id=11)
        self.assertEqual(row.hidden_at.isoformat(), "2025-01-02T03:04:05+00:00")
