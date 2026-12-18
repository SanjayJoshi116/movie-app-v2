"""show-news-bell: tracked shows' facts cached per show, new-episode and
season items in the poll, their unread keys, and one shared poll deadline."""
import threading
import time
from datetime import timedelta
from unittest.mock import patch

import requests
from django.contrib.auth.models import User
from django.test import SimpleTestCase
from django.utils import timezone
from rest_framework.test import APITestCase

from userdata import show_news
from userdata.models import EpisodeProgress, FollowedPerson, NotificationCheckpoint, WatchedEntry
from userdata.show_news import FETCHER, _fetch_show, _show_key, fetch_shows, show_cache
from userdata.social_views import _recent_key, credits_cache
from userdata.tests.waiting import wait_for

NEW_RELEASES = "/api/notifications/new-releases/"
MARK_SEEN = "/api/notifications/mark-seen/"


def _day(offset):
    return (timezone.now().date() + timedelta(days=offset)).isoformat()


def _tv(name="Show", last=None, next_=None, **extra):
    """A TMDB /tv/{id} answer."""
    def ep(v):
        return None if v is None else {"season_number": v[0], "episode_number": v[1], "air_date": v[2],
                                       "name": "SPOILER TITLE", "overview": "SPOILER"}
    return {"name": name, "poster_path": "/p.jpg", "status": "Returning Series",
            "last_episode_to_air": ep(last), "next_episode_to_air": ep(next_), **extra}


def _not_found():
    response = requests.Response()
    response.status_code = 404
    return requests.HTTPError(response=response)


def _facts(name="Show", last=None, next_=None):
    return {"name": name, "poster_path": None, "status": "Returning Series", "last": last, "next": next_}


class CleaningTests(SimpleTestCase):
    @patch("userdata.tmdb_client._get")
    def test_keeps_only_the_fields_read_and_never_episode_titles(self, mock_get):
        mock_get.return_value = _tv(last=[3, 4, "2026-12-08"], next_=[3, 5, "2026-12-15"])
        facts = _fetch_show(1)
        self.assertEqual(facts, {"name": "Show", "poster_path": "/p.jpg", "status": "Returning Series",
                                 "last": [3, 4, "2026-12-08"], "next": [3, 5, "2026-12-15"], "seasons": [],
                                 "genres": [], "minutes": None, "services": None})
        self.assertNotIn("SPOILER", repr(facts))

    @patch("userdata.tmdb_client._get")
    def test_seasons_are_regular_ones_in_order_with_bad_entries_left_out(self, mock_get):
        mock_get.return_value = _tv(seasons=[
            {"season_number": 2, "episode_count": 6, "name": "SPOILER"}, {"season_number": 0, "episode_count": 9},
            {"season_number": 1, "episode_count": 10}, {"season_number": "3", "episode_count": 4},
            {"season_number": 4, "episode_count": None}, {"season_number": 5, "episode_count": True}, None, "x",
        ])
        self.assertEqual(_fetch_show(1)["seasons"], [[1, 10], [2, 6]])
        for bad in (None, {}, "nope"):
            mock_get.return_value = _tv(seasons=bad)
            self.assertEqual(_fetch_show(1)["seasons"], [])

    @patch("userdata.tmdb_client._get")
    def test_genres_episode_length_and_services_come_with_the_same_call(self, mock_get):
        answer = _tv(
            last=[1, 2, "2026-12-08"], genres=[{"id": 18}, {"name": "x"}], episode_run_time=[30],
            **{"watch/providers": {"results": {"US": {"flatrate": [{"provider_id": 8}]}}}},
        )
        answer["last_episode_to_air"]["runtime"] = 52
        mock_get.return_value = answer
        facts = _fetch_show(1)
        self.assertEqual((facts["genres"], facts["minutes"], facts["services"]), ([18], 52, {"US": [8]}))
        mock_get.assert_called_once_with("/tv/1", {"append_to_response": "watch/providers"})
        # No latest length: the usual one, else unknown, never zero.
        answer["last_episode_to_air"]["runtime"] = None
        self.assertEqual(_fetch_show(1)["minutes"], 30)
        answer["episode_run_time"] = []
        self.assertIsNone(_fetch_show(1)["minutes"])

    @patch("userdata.tmdb_client._get")
    def test_malformed_episodes_read_as_none(self, mock_get):
        for bad in ({"season_number": "3", "episode_number": 4, "air_date": "2026-12-08"},
                    {"season_number": 3, "episode_number": 0, "air_date": "2026-12-08"},
                    {"season_number": 3, "episode_number": 4, "air_date": "2026-02-30"},
                    {"season_number": 3, "episode_number": 4}, "nope", None):
            mock_get.return_value = {"name": "S", "last_episode_to_air": bad, "next_episode_to_air": bad}
            facts = _fetch_show(1)
            self.assertEqual((facts["last"], facts["next"]), (None, None), bad)

    @patch("userdata.tmdb_client._get")
    def test_an_answer_without_a_name_is_a_failure(self, mock_get):
        for body in ({"name": ""}, {"name": None}, {}):
            mock_get.return_value = body
            with self.assertRaises(ValueError):
                _fetch_show(1)


class FetchShowsTests(SimpleTestCase):
    @patch("userdata.tmdb_client._get")
    def test_fetches_caches_and_shares(self, mock_get):
        mock_get.return_value = _tv(last=[1, 2, "2026-12-01"])
        got = fetch_shows([1], time.monotonic() + 5)
        self.assertEqual(got[1]["last"], [1, 2, "2026-12-01"])
        mock_get.reset_mock()
        # Another user's poll reads the same row.
        self.assertEqual(fetch_shows([1], time.monotonic() + 5)[1]["name"], "Show")
        mock_get.assert_not_called()

    @patch("userdata.tmdb_client._get")
    def test_404_settles_as_nothing_to_report(self, mock_get):
        mock_get.side_effect = _not_found()
        self.assertEqual(fetch_shows([1], time.monotonic() + 5), {1: {}})
        self.assertEqual(FETCHER.cached([1]), {1: {}})

    @patch("userdata.tmdb_client._get")
    def test_failure_isnt_cached(self, mock_get):
        mock_get.side_effect = requests.ConnectionError("down")
        self.assertEqual(fetch_shows([1], time.monotonic() + 5), {})
        self.assertIsNone(show_cache().get(_show_key(1)))
        mock_get.side_effect = None
        mock_get.return_value = _tv()
        self.assertIn(1, fetch_shows([1], time.monotonic() + 5))

    @patch("userdata.tmdb_client._get")
    def test_expired_facts_answer_only_when_the_refetch_fails(self, mock_get):
        mock_get.return_value = _tv(last=[1, 2, "2026-12-01"])
        fetch_shows([1], time.monotonic() + 5)
        show_cache().delete(_show_key(1))  # its 6 hours passed
        mock_get.side_effect = requests.ConnectionError("down")
        old = fetch_shows([1], time.monotonic() + 5)
        self.assertEqual(old[1]["last"], [1, 2, "2026-12-01"])
        # Mark-seen records what the poll showed.
        self.assertEqual(FETCHER.cached([1]), old)
        # Never taken for fresh: the next call asks again.
        mock_get.side_effect = None
        mock_get.return_value = _tv(last=[1, 3, "2026-12-08"])
        self.assertEqual(fetch_shows([1], time.monotonic() + 5)[1]["last"], [1, 3, "2026-12-08"])

    @patch("userdata.tmdb_client._get")
    def test_at_most_twenty_uncached_per_call(self, mock_get):
        mock_get.return_value = _tv()
        got = fetch_shows(list(range(1, 61)), time.monotonic() + 10)
        self.assertEqual(len(got), show_news.SHOW_NEWS_MAX_FETCH)
        self.assertEqual(mock_get.call_count, show_news.SHOW_NEWS_MAX_FETCH)

    @patch("userdata.tmdb_client._get")
    def test_deadline_respected_and_late_result_cached_next_call(self, mock_get):
        release = threading.Event()

        def slow(path, *a, **k):
            release.wait(5)
            return _tv()
        mock_get.side_effect = slow
        started = time.monotonic()
        self.assertEqual(fetch_shows([1], time.monotonic() + 0.2), {})
        self.assertLess(time.monotonic() - started, 2)
        release.set()
        wait_for(lambda: not show_news._late_pending)
        mock_get.side_effect = None
        mock_get.reset_mock()
        self.assertIn(1, fetch_shows([1], time.monotonic() + 5))
        mock_get.assert_not_called()

    @patch("userdata.tmdb_client._get")
    def test_past_deadline_starts_nothing(self, mock_get):
        self.assertEqual(fetch_shows([1, 2], time.monotonic() - 1), {})
        mock_get.assert_not_called()


class ShowItemsTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="shows", password="Xk9#mQ2vTz8p")
        self.client.force_authenticate(user=self.user)
        NotificationCheckpoint.objects.create(user=self.user, last_seen_at=timezone.now(), seen_items=[])

    def _track(self, show_id, season, episode, facts):
        EpisodeProgress.objects.create(user=self.user, show_id=show_id, season_number=season, episode_number=episode)
        show_cache().set(_show_key(show_id), facts, 600)

    def _items(self):
        return self.client.get(NEW_RELEASES).data["items"]

    @patch("userdata.tmdb_client._get")
    def test_new_episode_item(self, mock_get):
        self._track(1, 3, 3, _facts("Severance", last=[3, 4, _day(-2)]))
        [item] = self._items()
        mock_get.assert_not_called()
        self.assertEqual((item["kind"], item["title"], item["season"], item["episode"], item["isUnread"]),
                         ("episode", "Severance", 3, 4, True))
        self.assertEqual(item["releaseDate"], _day(-2))

    @patch("userdata.tmdb_client._get")
    def test_no_episode_item_when_level_ahead_or_long_ago(self, _mock_get):
        self._track(1, 3, 4, _facts(last=[3, 4, _day(-2)]))  # level
        self._track(2, 4, 1, _facts(last=[3, 9, _day(-2)]))  # ahead
        self._track(3, 1, 5, _facts(last=[2, 1, _day(-200)]))  # behind, nothing recent
        self.assertEqual(self._items(), [])

    @patch("userdata.tmdb_client._get")
    def test_watched_shows_give_nothing(self, _mock_get):
        self._track(1, 3, 3, _facts(last=[3, 4, _day(-2)], next_=[4, 1, _day(20)]))
        WatchedEntry.objects.create(user=self.user, media_id=1, media_type="tv", title="Show")
        self.assertEqual(self._items(), [])

    @patch("userdata.tmdb_client._get")
    def test_season_item_only_for_a_dated_first_episode(self, _mock_get):
        self._track(1, 3, 10, _facts("Next Season", next_=[4, 1, _day(20)]))
        self._track(2, 3, 3, _facts("Mid Season", next_=[3, 5, _day(3)]))
        self._track(3, 3, 10, _facts("Started", next_=[4, 1, _day(-1)]))
        items = self._items()
        self.assertEqual([(i["kind"], i["title"], i["season"]) for i in items], [("season", "Next Season", 4)])
        self.assertNotIn("episode", items[0])

    @patch("userdata.tmdb_client._get")
    def test_a_newer_episode_is_unread_again(self, _mock_get):
        self._track(1, 3, 3, _facts(last=[3, 4, _day(-3)]))
        self.client.post(MARK_SEEN)
        self.assertFalse(self._items()[0]["isUnread"])
        show_cache().set(_show_key(1), _facts(last=[3, 5, _day(-1)]), 600)
        [item] = self._items()
        self.assertEqual((item["episode"], item["isUnread"]), (5, True))

    @patch("userdata.tmdb_client._get")
    def test_mark_seen_records_show_keys_without_tmdb(self, mock_get):
        self._track(1, 3, 3, _facts(last=[3, 4, _day(-3)], next_=[4, 1, _day(10)]))
        self.client.post(MARK_SEEN)
        mock_get.assert_not_called()
        seen = NotificationCheckpoint.objects.get(user=self.user).seen_items
        self.assertEqual(sorted(seen), sorted([[1, "tv:season:4"], [1, "tv:ep:3:4"]]))

    @patch("userdata.tmdb_client._get")
    def test_merged_with_releases_newest_first(self, _mock_get):
        FollowedPerson.objects.create(user=self.user, person_id=5, name="P")
        credits_cache().set(_recent_key(5), [{
            "id": 70, "media_type": "movie", "title": "Film", "poster_path": None, "release_date": _day(-1),
            "vote_average": 0, "acting": True, "character": "", "jobs": [],
        }], 600)
        self._track(1, 3, 3, _facts(last=[3, 4, _day(-5)], next_=[4, 1, _day(10)]))
        self.assertEqual([i["kind"] for i in self._items()], ["season", "release", "episode"])

    @patch("userdata.tmdb_client._get")
    def test_uncached_show_is_fetched_in_the_poll(self, mock_get):
        EpisodeProgress.objects.create(user=self.user, show_id=1, season_number=1, episode_number=1)
        mock_get.return_value = _tv("Fetched", last=[1, 2, _day(-1)])
        [item] = self._items()
        self.assertEqual(item["title"], "Fetched")

    @patch("userdata.notifications_views.NOTIFICATIONS_BUDGET_SECONDS", 0.5)
    @patch("userdata.tmdb_client._get")
    def test_slow_people_and_shows_share_one_budget(self, mock_get):
        release = threading.Event()
        FollowedPerson.objects.create(user=self.user, person_id=5, name="P")
        EpisodeProgress.objects.create(user=self.user, show_id=1, season_number=1, episode_number=1)

        def slow(path, *a, **k):
            release.wait(5)
            return {"cast": [], "crew": []} if path.startswith("/person/") else _tv()
        mock_get.side_effect = slow
        started = time.monotonic()
        res = self.client.get(NEW_RELEASES)
        elapsed = time.monotonic() - started
        release.set()
        self.assertEqual(res.status_code, 200)
        self.assertLess(elapsed, 1.5)  # one 0.5 s budget, not one per fetch set

    @patch("userdata.tmdb_client._get")
    def test_only_the_five_soonest_seasons_are_shown(self, _mock_get):
        for n in range(1, 41):
            self._track(n, 1, 9, _facts(f"Show {n}", next_=[2, 1, _day(n)]))
        self._track(50, 3, 3, _facts("Aired", last=[3, 4, _day(-2)]))
        items = self._items()
        self.assertEqual([i["id"] for i in items], [5, 4, 3, 2, 1, 50])

    @patch("userdata.tmdb_client._get")
    def test_specials_are_no_news(self, _mock_get):
        self._track(1, 3, 3, _facts(next_=[0, 1, _day(5)]))
        self._track(2, 0, 1, _facts(last=[0, 2, _day(-1)]))
        self.assertEqual(self._items(), [])

    @patch("userdata.tmdb_client._get")
    def test_mark_seen_records_only_the_keys_the_client_showed(self, mock_get):
        self._track(1, 3, 3, _facts(last=[3, 4, _day(-3)], next_=[4, 1, _day(10)]))
        shown = [i["seenKey"] for i in self._items()]
        self.assertEqual(shown, ["1:tv:season:4", "1:tv:ep:3:4"])
        # Cached by another poll after this client's: never on its screen.
        self._track(2, 1, 1, _facts("Late", last=[1, 2, _day(-1)]))
        self.assertEqual(self.client.post(MARK_SEEN, {"keys": shown}, format="json").status_code, 204)
        mock_get.assert_not_called()
        self.assertEqual({i["seenKey"]: i["isUnread"] for i in self._items()},
                         {"1:tv:season:4": False, "1:tv:ep:3:4": False, "2:tv:ep:1:2": True})

    @patch("userdata.tmdb_client._get")
    def test_a_shown_item_is_seen_though_its_facts_expired_since(self, _mock_get):
        facts = _facts(last=[3, 4, _day(-3)])
        self._track(1, 3, 3, facts)
        shown = [i["seenKey"] for i in self._items()]
        show_cache().clear()
        self.client.post(MARK_SEEN, {"keys": shown}, format="json")
        show_cache().set(_show_key(1), facts, 600)
        self.assertFalse(self._items()[0]["isUnread"])

    def test_malformed_keys_are_refused(self):
        for keys in (["0:movie"], ["1:person"], ["1"], ["1:tv:ep:3:4:5"], ["x"], "1:movie", ["1:movie"] * 101, [None]):
            with self.subTest(keys=keys):
                res = self.client.post(MARK_SEEN, {"keys": keys}, format="json")
                self.assertEqual(res.status_code, 400)
        self.assertEqual(NotificationCheckpoint.objects.get(user=self.user).seen_items, [])

    @patch("userdata.tmdb_client._get")
    def test_every_kind_of_key_the_poll_sends_is_accepted(self, _mock_get):
        for key in ("12:movie", "12:tv", "7:tv:ep:3:4", "7:tv:season:4", "9:movie:digital:US"):
            self.assertEqual(self.client.post(MARK_SEEN, {"keys": [key]}, format="json").status_code, 204, key)
