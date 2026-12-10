"""mute-notification-items: muting titles, their limit, and their exclusion
from the bell, mark-seen, "New from" and the calendar's followed releases."""
from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth.models import User
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from userdata import library_limits
from userdata.models import EpisodeProgress, FollowedPerson, MutedTitle, NotificationCheckpoint
from userdata.show_news import _show_key, show_cache
from userdata.social_views import _credits_key, _recent_key, credits_cache

URL = "/api/notifications/muted/"
NEW_RELEASES = "/api/notifications/new-releases/"
MARK_SEEN = "/api/notifications/mark-seen/"
RECS = "/api/recommendations/followed-people/"
UPCOMING = "/api/followed-people/upcoming/"


def _day(offset):
    return (timezone.now().date() + timedelta(days=offset)).isoformat()


def _credit(cid, day, media_type="movie"):
    return {"id": cid, "media_type": media_type, "title": f"T{cid}", "poster_path": None, "release_date": day,
            "vote_average": 0, "acting": True, "character": "", "jobs": []}


class MuteApiTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="mute", password="Xk9#mQ2vTz8p")
        self.client.force_authenticate(user=self.user)

    def _mute(self, media_id=1, media_type="movie", title="Doc"):
        return self.client.post(URL, {"mediaId": media_id, "mediaType": media_type, "title": title}, format="json")

    def test_mute_list_unmute(self):
        self.assertEqual(self._mute().status_code, status.HTTP_201_CREATED)
        self._mute(2, "tv", "Reality")
        listed = self.client.get(URL).data["results"]
        self.assertEqual([(m["mediaId"], m["mediaType"], m["title"]) for m in listed],
                         [(2, "tv", "Reality"), (1, "movie", "Doc")])
        self.assertEqual(self.client.delete(f"{URL}movie/1/").status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(self.client.delete(f"{URL}movie/1/").status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.client.delete(f"{URL}book/2/").status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual([m["mediaId"] for m in self.client.get(URL).data["results"]], [2])

    def test_repeat_mute_is_one_entry(self):
        self._mute()
        self.assertEqual(self._mute().status_code, status.HTTP_200_OK)
        self.assertEqual(MutedTitle.objects.filter(user=self.user).count(), 1)

    def test_bad_input_is_refused(self):
        for body in ({"mediaId": 0, "mediaType": "movie"}, {"mediaId": 1, "mediaType": "book"},
                     {"mediaId": 1, "mediaType": "movie", "title": "x" * 501}, ["nope"]):
            self.assertEqual(self.client.post(URL, body, format="json").status_code, status.HTTP_400_BAD_REQUEST, body)

    @patch.dict(library_limits.LIMITS, {"muted": (2, "You can hide at most {:,} titles from notifications.")})
    def test_limit(self):
        self._mute(1)
        self._mute(2)
        res = self._mute(3)
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("2", str(res.data))
        self.assertEqual(self._mute(1).status_code, status.HTTP_200_OK)  # an existing one is never refused

    def test_isolation(self):
        other = User.objects.create_user(username="other", password="Xk9#mQ2vTz8p")
        MutedTitle.objects.create(user=other, media_id=5, media_type="movie", title="Theirs")
        self.assertEqual(self.client.get(URL).data["results"], [])
        self.assertEqual(self.client.delete(f"{URL}movie/5/").status_code, status.HTTP_404_NOT_FOUND)
        self.assertTrue(MutedTitle.objects.filter(user=other).exists())

    def test_bulk_round_trip(self):
        res = self.client.post(f"{URL}bulk/", {"entries": [
            {"mediaId": 1, "mediaType": "movie", "title": "A", "mutedAt": "2024-01-02T10:00:00Z"},
            {"mediaId": 2, "mediaType": "tv", "title": "B"},
            {"mediaId": 1, "mediaType": "movie", "title": "A again"},
        ]}, format="json")
        self.assertEqual(res.data, {"added": 2, "skipped": 1, "ignored": 0, "overLimit": 0})
        first = MutedTitle.objects.get(user=self.user, media_id=1)
        self.assertEqual(first.muted_at.isoformat().replace("+00:00", "Z"), "2024-01-02T10:00:00Z")


class MuteExclusionTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="excl", password="Xk9#mQ2vTz8p")
        self.client.force_authenticate(user=self.user)
        NotificationCheckpoint.objects.create(user=self.user, last_seen_at=timezone.now(), seen_items=[])
        day = _day(-3)
        for person_id in (1, 2):  # two followed people bring the same title
            FollowedPerson.objects.create(user=self.user, person_id=person_id, name=f"P{person_id}")
            for key in (_recent_key(person_id), _credits_key(person_id)):
                credits_cache().set(key, [_credit(10, day), _credit(11, day)], 600)
        MutedTitle.objects.create(user=self.user, media_id=10, media_type="movie", title="T10")

    @patch("userdata.tmdb_client._get")
    def test_poll_leaves_muted_out_and_doesnt_count_it(self, _mock_get):
        res = self.client.get(NEW_RELEASES)
        self.assertEqual([i["id"] for i in res.data["items"]], [11])
        self.assertEqual(res.data["unreadCount"], 1)

    @patch("userdata.tmdb_client._get")
    def test_mark_seen_doesnt_record_muted(self, _mock_get):
        self.client.post(MARK_SEEN)
        self.assertEqual(NotificationCheckpoint.objects.get(user=self.user).seen_items, [[11, "movie"]])

    @patch("userdata.tmdb_client._get")
    def test_new_from_leaves_muted_out_for_every_person(self, _mock_get):
        sections = self.client.get(RECS).data
        self.assertEqual(len(sections), 2)
        for section in sections:
            self.assertEqual([i["id"] for i in section["items"]], [11])

    def test_calendar_followed_releases_leave_muted_out(self):
        start = timezone.now().date() - timedelta(days=5)
        res = self.client.get(UPCOMING, {"from": start.isoformat(), "to": (start + timedelta(days=7)).isoformat()})
        self.assertEqual([i["id"] for i in res.data["items"]], [11])

    @patch("userdata.tmdb_client._get")
    def test_muted_show_has_no_show_news(self, _mock_get):
        EpisodeProgress.objects.create(user=self.user, show_id=50, season_number=1, episode_number=1)
        show_cache().set(_show_key(50), {"name": "S", "poster_path": None, "status": "Returning Series",
                                         "last": [1, 2, _day(-1)], "next": [2, 1, _day(10)]}, 600)
        kinds = {i["kind"] for i in self.client.get(NEW_RELEASES).data["items"]}
        self.assertEqual(kinds, {"release", "episode", "season"})
        MutedTitle.objects.create(user=self.user, media_id=50, media_type="tv", title="S")
        self.assertEqual({i["kind"] for i in self.client.get(NEW_RELEASES).data["items"]}, {"release"})

    @patch("userdata.tmdb_client._get")
    def test_unmuting_brings_it_back(self, _mock_get):
        self.client.delete(f"{URL}movie/10/")
        self.assertEqual(sorted(i["id"] for i in self.client.get(NEW_RELEASES).data["items"]), [10, 11])
