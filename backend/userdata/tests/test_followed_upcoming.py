"""calendar-followed-people: GET followed-people/upcoming/ reads saved credits
only, applies each follow's scope and merges people per title."""
from unittest.mock import patch

from django.contrib.auth.models import User
from rest_framework import status
from rest_framework.test import APITestCase

from userdata.models import FollowedPerson
from userdata.social_views import _credits_key, credits_cache

URL = "/api/followed-people/upcoming/"


def _credit(cid, day, media_type="movie", acting=True, jobs=()):
    return {"id": cid, "media_type": media_type, "title": f"T{cid}", "poster_path": None, "release_date": day,
            "vote_average": 6.5, "acting": acting, "character": "", "jobs": [list(j) for j in jobs]}


class FollowedUpcomingTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="cal", password="Xk9#mQ2vTz8p")
        self.client.force_authenticate(user=self.user)

    def _get(self, start="2026-12-10", end="2026-12-17"):
        return self.client.get(URL, {"from": start, "to": end})

    def _follow(self, person_id, name, scope="all", credits=None):
        FollowedPerson.objects.create(user=self.user, person_id=person_id, name=name, scope=scope)
        if credits is not None:
            credits_cache().set(_credits_key(person_id), credits, 600)

    def test_range_is_validated(self):
        for start, end in (("2026-12-10", "2027-02-08"), ("2026-12-17", "2026-12-10"), ("nope", "2026-12-10")):
            self.assertEqual(self._get(start, end).status_code, status.HTTP_400_BAD_REQUEST, (start, end))
        self.assertEqual(self.client.get(URL).status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self._get("2026-12-01", "2027-01-01").status_code, status.HTTP_200_OK)  # 31 days

    @patch("userdata.tmdb_client._session.request")
    def test_reads_saved_credits_only(self, mock_request):
        self._follow(1, "Cached", credits=[_credit(10, "2026-12-12")])
        self._follow(2, "Cold")
        res = self._get()
        mock_request.assert_not_called()
        self.assertEqual([i["id"] for i in res.data["items"]], [10])
        self.assertEqual(res.data["uncachedPeople"], 1)

    def test_bounds_are_inclusive(self):
        self._follow(1, "P", credits=[
            _credit(1, "2026-12-09"), _credit(2, "2026-12-10"), _credit(3, "2026-12-17"), _credit(4, "2026-12-18"),
            _credit(5, None),
        ])
        self.assertEqual([i["id"] for i in self._get().data["items"]], [2, 3])

    def test_scope_is_applied(self):
        self._follow(1, "Actor", scope="acting", credits=[
            _credit(10, "2026-12-12"), _credit(11, "2026-12-12", acting=False, jobs=[("Production", "Producer")]),
        ])
        self.assertEqual([i["id"] for i in self._get().data["items"]], [10])

    def test_two_people_on_one_title_merge(self):
        self._follow(1, "Director", credits=[_credit(10, "2026-12-12", acting=False, jobs=[("Directing", "Director")])])
        self._follow(2, "  ", credits=[_credit(10, "2026-12-12"), _credit(10, "2026-12-12", media_type="tv")])
        items = self._get().data["items"]
        movie = next(i for i in items if i["type"] == "movie")
        self.assertEqual(sorted(movie["people"]), ["Director", "Person 2"])
        self.assertEqual(len(items), 2)  # a movie and a show sharing an id stay apart
        self.assertEqual(set(movie), {"id", "type", "title", "posterPath", "voteAverage", "releaseDate", "people"})

    def test_sorted_by_date(self):
        self._follow(1, "P", credits=[_credit(1, "2026-12-15"), _credit(2, "2026-12-11")])
        self.assertEqual([i["releaseDate"] for i in self._get().data["items"]], ["2026-12-11", "2026-12-15"])

    def test_other_users_follows_are_never_read(self):
        other = User.objects.create_user(username="other", password="Xk9#mQ2vTz8p")
        FollowedPerson.objects.create(user=other, person_id=9, name="Theirs")
        credits_cache().set(_credits_key(9), [_credit(90, "2026-12-12")], 600)
        res = self._get()
        self.assertEqual((res.data["items"], res.data["uncachedPeople"]), ([], 0))

    def test_needs_authentication(self):
        self.client.force_authenticate(user=None)
        self.assertEqual(self._get().status_code, status.HTTP_401_UNAUTHORIZED)
