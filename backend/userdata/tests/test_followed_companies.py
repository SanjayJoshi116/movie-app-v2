"""follow-studios: following studios (the API, limits and restore) and their
news in the bell (cached per studio, one shared poll deadline, dedupe and
unread keys)."""
import threading
import time
from datetime import timedelta
from unittest.mock import patch

import requests
from django.contrib.auth.models import User
from django.test import SimpleTestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from userdata import company_news, notifications_views
from userdata.company_news import (
    COMPANY_NEWS_MAX_FETCH, FETCHER as COMPANY_FETCHER, _company_key, _fetch_company, cached_companies, company_cache,
)
from userdata.models import FollowedCompany, FollowedPerson, MutedTitle, NotificationCheckpoint, WatchedEntry
from userdata.social_views import _recent_key, credits_cache
from userdata.tests.waiting import wait_for

LIST = "/api/followed-companies/"
BULK = "/api/followed-companies/bulk/"
NEW_RELEASES = "/api/notifications/new-releases/"
MARK_SEEN = "/api/notifications/mark-seen/"
PASSWORD = "Xk9#mQ2vTz8p"


def _day(offset):
    return (timezone.now().date() + timedelta(days=offset)).isoformat()


def _not_found():
    response = requests.Response()
    response.status_code = 404
    return requests.HTTPError(response=response)


def _discover(path, params=None, *a, **k):
    """TMDB discover answers: one film and one show, both released 3 days ago."""
    if path == "/discover/movie":
        return {"results": [{"id": 70, "title": "Studio Film", "release_date": _day(-3), "poster_path": "/f.jpg",
                             "vote_average": 7.5}]}
    return {"results": [{"id": 80, "name": "Studio Show", "first_air_date": _day(-3), "poster_path": None,
                         "vote_average": None}]}


def _item(id_, media_type="movie", title="Film", day=None):
    return {"id": id_, "media_type": media_type, "title": title, "poster_path": None, "vote_average": 0,
            "release_date": day or _day(-3)}


class FollowApiTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="studios", password=PASSWORD)
        self.client.force_authenticate(user=self.user)

    def test_follow_list_unfollow(self):
        res = self.client.post(LIST, {"companyId": 41077, "name": "A24", "logoPath": "/a24.png"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual((res.data["companyId"], res.data["name"], res.data["logoPath"]), (41077, "A24", "/a24.png"))
        # A repeat follow succeeds without a second row.
        again = self.client.post(LIST, {"companyId": 41077, "name": "A24"}, format="json")
        self.assertEqual(again.status_code, status.HTTP_200_OK)
        self.assertEqual(FollowedCompany.objects.filter(user=self.user).count(), 1)

        self.client.post(LIST, {"companyId": 10342, "name": "Studio Ghibli"}, format="json")
        listed = self.client.get(LIST).data["results"]
        self.assertEqual([r["companyId"] for r in listed], [10342, 41077])  # newest follow first

        self.assertEqual(self.client.delete(f"{LIST}41077/").status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(self.client.delete(f"{LIST}41077/").status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual([r["companyId"] for r in self.client.get(LIST).data["results"]], [10342])

    def test_bad_input_is_refused(self):
        for body in ({}, {"companyId": 0}, {"companyId": 2**31}, {"companyId": 1, "name": "x" * 501}):
            self.assertEqual(self.client.post(LIST, body, format="json").status_code, 400, body)

    def test_limit_names_200(self):
        FollowedCompany.objects.bulk_create(
            [FollowedCompany(user=self.user, company_id=i, name="s") for i in range(1, 201)]
        )
        res = self.client.post(LIST, {"companyId": 999, "name": "One more"}, format="json")
        self.assertEqual(res.status_code, 400)
        self.assertIn("200", str(res.data))
        # Already followed: still fine at the limit.
        self.assertEqual(self.client.post(LIST, {"companyId": 5, "name": "s"}, format="json").status_code, 200)

    def test_bulk_restore_keeps_times_and_skips_existing(self):
        FollowedCompany.objects.create(user=self.user, company_id=1, name="Kept")
        res = self.client.post(BULK, {"entries": [
            {"companyId": 1, "name": "Dup"},
            {"companyId": 2, "name": "Old", "followedAt": "2024-05-01T10:00:00Z"},
        ]}, format="json")
        self.assertEqual(res.status_code, 200)
        self.assertEqual((res.data["added"], res.data["skipped"]), (1, 1))
        old = FollowedCompany.objects.get(user=self.user, company_id=2)
        self.assertEqual(old.followed_at.year, 2024)
        self.assertEqual(FollowedCompany.objects.get(user=self.user, company_id=1).name, "Kept")

    def test_other_users_follows_are_separate(self):
        other = User.objects.create_user(username="other", password=PASSWORD)
        FollowedCompany.objects.create(user=other, company_id=3, name="Theirs")
        self.assertEqual(self.client.get(LIST).data["results"], [])
        self.client.delete(f"{LIST}3/")
        self.assertTrue(FollowedCompany.objects.filter(user=other).exists())


class FetchCompaniesTests(SimpleTestCase):
    @patch("userdata.tmdb_client._get")
    def test_two_discover_calls_cleaned_and_cached(self, mock_get):
        mock_get.side_effect = _discover
        got = COMPANY_FETCHER.fetch([41077], time.monotonic() + 5, COMPANY_NEWS_MAX_FETCH)
        self.assertEqual([(i["id"], i["media_type"], i["title"]) for i in got[41077]],
                         [(70, "movie", "Studio Film"), (80, "tv", "Studio Show")])
        self.assertEqual(got[41077][1]["vote_average"], 0)  # a null score reads as 0
        paths = sorted(c.args[0] for c in mock_get.call_args_list)
        self.assertEqual(paths, ["/discover/movie", "/discover/tv"])
        params = mock_get.call_args_list[0].args[1]
        self.assertEqual(params["with_companies"], 41077)
        mock_get.reset_mock()
        self.assertIn(41077, COMPANY_FETCHER.fetch([41077], time.monotonic() + 5, COMPANY_NEWS_MAX_FETCH))
        mock_get.assert_not_called()

    @patch("userdata.tmdb_client._get")
    def test_out_of_window_and_malformed_results_dropped(self, mock_get):
        mock_get.return_value = {"results": [
            {"id": 1, "title": "Old", "release_date": _day(-100)},
            {"id": 2, "title": "", "release_date": _day(-1)},
            {"id": 3, "title": "Bad date", "release_date": "2026-02-30"},
            {"id": "4", "title": "Bad id", "release_date": _day(-1)},
            {"id": 5, "title": "Kept", "release_date": _day(-1)},
        ]}
        self.assertEqual([i["id"] for i in _fetch_company(1) if i["media_type"] == "movie"], [5])

    @patch("userdata.tmdb_client._get")
    def test_failure_isnt_cached_and_404_settles(self, mock_get):
        mock_get.side_effect = requests.ConnectionError("down")
        self.assertEqual(COMPANY_FETCHER.fetch([1], time.monotonic() + 5, COMPANY_NEWS_MAX_FETCH), {})
        self.assertIsNone(company_cache().get(_company_key(1)))
        mock_get.side_effect = _not_found()
        self.assertEqual(COMPANY_FETCHER.fetch([1], time.monotonic() + 5, COMPANY_NEWS_MAX_FETCH), {1: []})
        self.assertEqual(cached_companies([1]), {1: []})

    @patch("userdata.tmdb_client._get")
    def test_answer_without_results_is_a_failure(self, mock_get):
        mock_get.return_value = {"results": None}
        self.assertEqual(COMPANY_FETCHER.fetch([1], time.monotonic() + 5, COMPANY_NEWS_MAX_FETCH), {})

    @patch("userdata.tmdb_client._get")
    def test_at_most_ten_uncached_per_call(self, mock_get):
        mock_get.side_effect = _discover
        got = COMPANY_FETCHER.fetch(list(range(1, 51)), time.monotonic() + 10, COMPANY_NEWS_MAX_FETCH)
        self.assertEqual(len(got), COMPANY_NEWS_MAX_FETCH)
        self.assertEqual(mock_get.call_count, 2 * company_news.COMPANY_NEWS_MAX_FETCH)

    @patch("userdata.tmdb_client._get")
    def test_deadline_respected_and_late_result_cached_next_call(self, mock_get):
        release = threading.Event()

        def slow(path, *a, **k):
            release.wait(5)
            return _discover(path)
        mock_get.side_effect = slow
        started = time.monotonic()
        self.assertEqual(COMPANY_FETCHER.fetch([1], time.monotonic() + 0.2, COMPANY_NEWS_MAX_FETCH), {})
        self.assertLess(time.monotonic() - started, 2)
        release.set()
        wait_for(lambda: not company_news._late_pending)
        mock_get.side_effect = None
        mock_get.reset_mock()
        self.assertIn(1, COMPANY_FETCHER.fetch([1], time.monotonic() + 5, COMPANY_NEWS_MAX_FETCH))
        mock_get.assert_not_called()


class StudioItemsTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="bell", password=PASSWORD)
        self.client.force_authenticate(user=self.user)
        NotificationCheckpoint.objects.create(user=self.user, last_seen_at=timezone.now(), seen_items=[])
        FollowedCompany.objects.create(user=self.user, company_id=41077, name="A24")

    def _cache(self, items):
        company_cache().set(_company_key(41077), items, 600)

    def _items(self):
        return self.client.get(NEW_RELEASES).data["items"]

    @patch("userdata.tmdb_client._get")
    def test_studio_release_labelled_with_the_studio(self, mock_get):
        self._cache([_item(70, title="Studio Film")])
        [item] = self._items()
        mock_get.assert_not_called()
        self.assertEqual((item["kind"], item["title"], item["studioName"], item["personName"], item["isUnread"]),
                         ("release", "Studio Film", "A24", "", True))

    @patch("userdata.tmdb_client._get")
    def test_outside_the_window_watched_and_muted_left_out(self, _mock_get):
        self._cache([_item(1, day=_day(-40)), _item(2, day=_day(2)), _item(3), _item(4), _item(5, title="Kept")])
        WatchedEntry.objects.create(user=self.user, media_id=3, media_type="movie", title="w")
        MutedTitle.objects.create(user=self.user, media_id=4, media_type="movie", title="m")
        self.assertEqual([i["id"] for i in self._items()], [5])

    @patch("userdata.tmdb_client._get")
    def test_title_from_a_person_appears_once_with_the_person(self, _mock_get):
        FollowedPerson.objects.create(user=self.user, person_id=5, name="Director")
        credits_cache().set(_recent_key(5), [{
            "id": 70, "media_type": "movie", "title": "Film", "poster_path": None, "release_date": _day(-3),
            "vote_average": 0, "acting": False, "character": "", "jobs": [["Directing", "Director"]],
        }], 600)
        self._cache([_item(70)])
        [item] = self._items()
        self.assertEqual((item["personName"], item.get("studioName")), ("Director", None))

    @patch("userdata.tmdb_client._get")
    def test_mark_seen_records_studio_keys_from_cache(self, mock_get):
        self._cache([_item(70)])
        self.client.post(MARK_SEEN)
        mock_get.assert_not_called()
        self.assertEqual(NotificationCheckpoint.objects.get(user=self.user).seen_items, [[70, "movie"]])
        self.assertFalse(self._items()[0]["isUnread"])

    @patch("userdata.tmdb_client._get")
    def test_each_studio_adds_at_most_its_newest_few(self, _mock_get):
        self._cache([_item(i, day=_day(-i)) for i in range(1, 11)])
        FollowedCompany.objects.create(user=self.user, company_id=2, name="Other")
        company_cache().set(_company_key(2), [_item(50, day=_day(-20))], 600)
        newest = list(range(1, notifications_views.STUDIO_ITEMS_MAX + 1))
        self.assertEqual([i["id"] for i in self._items()], [*newest, 50])

    @patch("userdata.tmdb_client._get")
    def test_watched_studio_title_recorded_so_unmarking_keeps_it_read(self, _mock_get):
        self._cache([_item(70)])
        WatchedEntry.objects.create(user=self.user, media_id=70, media_type="movie", title="w")
        self.client.post(MARK_SEEN)
        WatchedEntry.objects.filter(user=self.user).delete()
        self.assertFalse(self._items()[0]["isUnread"])

    @patch("userdata.tmdb_client._get")
    def test_uncached_studio_fetched_in_the_poll(self, mock_get):
        mock_get.side_effect = _discover
        self.assertEqual({i["title"] for i in self._items()}, {"Studio Film", "Studio Show"})

    @patch("userdata.tmdb_client._get")
    def test_failed_studio_doesnt_fail_the_poll(self, mock_get):
        mock_get.side_effect = requests.ConnectionError("down")
        res = self.client.get(NEW_RELEASES)
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["items"], [])

    @patch("userdata.notifications_views.NOTIFICATIONS_BUDGET_SECONDS", 0.5)
    @patch("userdata.tmdb_client._get")
    def test_slow_studio_shares_the_poll_budget(self, mock_get):
        release = threading.Event()
        FollowedPerson.objects.create(user=self.user, person_id=5, name="P")

        def slow(path, *a, **k):
            release.wait(5)
            return {"cast": [], "crew": []} if path.startswith("/person/") else _discover(path)
        mock_get.side_effect = slow
        started = time.monotonic()
        res = self.client.get(NEW_RELEASES)
        elapsed = time.monotonic() - started
        release.set()
        self.assertEqual(res.status_code, 200)
        self.assertLess(elapsed, 1.5)  # one 0.5 s budget, not one per fetch set
