"""up-next: each in-progress show's status from cached facts, the user's
progress and the device's day, and the endpoint that serves them."""
import re
import threading
import time
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import requests
from django.contrib.auth.models import User
from django.test import SimpleTestCase
from django.utils import timezone
from rest_framework.test import APITestCase

from userdata import show_news, up_next_views
from userdata.models import AbandonedEntry, EpisodeProgress, WatchedEntry
from userdata.show_news import _show_key, show_cache
from userdata.tests.waiting import wait_for
from userdata.up_next_views import show_status

URL = "/api/up-next/"
TODAY = date(2026, 12, 16)
NOW = datetime(2026, 12, 16, 12, tzinfo=UTC)
PASSWORD = "Xk9#mQ2vTz8p"


def _ago(days):
    return (TODAY - timedelta(days=days)).isoformat()


def _facts(last=None, next_=None, seasons=(), status="Returning Series", name="Show"):
    return {"name": name, "poster_path": None, "status": status, "last": last, "next": next_,
            "seasons": [list(s) for s in seasons]}


def _row(season, episode, updated_days_ago=1):
    return SimpleNamespace(season_number=season, episode_number=episode,
                           updated_at=NOW - timedelta(days=updated_days_ago))


class ShowStatusTests(SimpleTestCase):
    def _status(self, row, facts, today=TODAY):
        return show_status(row, facts, today, NOW)

    def _short(self, *args, **kwargs):
        got = self._status(*args, **kwargs)
        return got["status"], got["behind"]

    def test_counts(self):
        sizes = [(1, 10), (2, 6), (3, 8)]
        for name, tracked, last, seasons, expected in (
            ("same season", (2, 5), [2, 9], (), ("behind", 4)),
            ("across seasons", (1, 8), [3, 2], sizes, ("behind", 10)),
            ("next season", (2, 6), [3, 1], sizes, ("behind", 1)),
            ("tracked past its season's count", (1, 12), [2, 3], sizes, ("behind", None)),
            ("last past its season's count", (1, 8), [2, 9], sizes, ("behind", None)),
            ("last season's count missing", (1, 8), [2, 3], [(1, 10)], ("behind", None)),
            ("tracked season's count missing", (1, 8), [2, 3], [(2, 6)], ("behind", None)),
            ("a season between missing", (1, 8), [3, 2], [(1, 10)], ("behind", None)),
            ("level", (3, 2), [3, 2], sizes, ("caught_up", 0)),
            ("ahead", (4, 1), [3, 2], sizes, ("caught_up", 0)),
        ):
            with self.subTest(name):
                self.assertEqual(self._short(_row(*tracked), _facts([*last, _ago(5)], seasons=seasons)), expected)

    def test_numbers_that_run_on_across_seasons(self):
        seasons = [(20, 130), (21, 197), (22, 67)]
        for tracked, expected in (
            ((21, 1080), None),  # across seasons
            ((22, 10), None),    # a position, as the TV page's stepper saves it
            ((22, 1150), 5),     # both run on: the difference holds
        ):
            with self.subTest(tracked):
                self.assertEqual(self._short(_row(*tracked), _facts([22, 1155, _ago(5)], seasons=seasons)),
                                 ("behind", expected))

    def test_a_huge_season_number_doesnt_loop(self):
        started = time.monotonic()
        self.assertEqual(self._short(_row(1, 1), _facts([2_000_000_000, 1, _ago(5)], seasons=[(1, 5)])),
                         ("behind", None))
        self.assertLess(time.monotonic() - started, 1)

    def test_caught_up_with_the_next_date(self):
        got = self._status(_row(3, 2), _facts([3, 2, _ago(5)], [3, 3, "2027-01-14"]))
        self.assertEqual(got, {"status": "caught_up", "behind": 0, "ended": False,
                               "next": {"season": 3, "episode": 3, "date": "2027-01-14"}})

    def test_ended(self):
        for status, ended in (("Ended", True), ("Canceled", True), ("Returning Series", False)):
            with self.subTest(status):
                got = self._status(_row(3, 2), _facts([3, 2, _ago(500)], status=status))
                self.assertEqual((got["status"], got["ended"], got["next"]), ("caught_up", ended, None))

    def test_next_today_isnt_counted_and_one_already_past_is(self):
        got = self._status(_row(3, 2), _facts([3, 2, _ago(7)], [3, 3, _ago(0)]))
        self.assertEqual((got["status"], got["next"]["date"]), ("caught_up", TODAY.isoformat()))
        got = self._status(_row(3, 2), _facts([3, 2, _ago(8)], [3, 3, _ago(1)]))
        self.assertEqual((got["status"], got["behind"], got["next"]), ("behind", 1, None))

    def test_device_day_either_side_of_midnight(self):
        # TMDB says S3 E3 aired on the 16th; a device still on the 15th hasn't got there.
        facts = _facts([3, 3, "2026-12-16"], [3, 4, "2026-12-23"], seasons=[(3, 8)])
        self.assertEqual(self._short(_row(3, 2), facts), ("behind", 1))
        got = self._status(_row(3, 2), facts, today=date(2026, 12, 15))
        self.assertEqual((got["status"], got["behind"], got["next"]["episode"]), ("caught_up", 0, 3))
        # Whether S3 E2 is out, or shares the 16th, isn't known.
        got = self._status(_row(3, 1), facts, today=date(2026, 12, 15))
        self.assertEqual((got["status"], got["behind"], got["next"]["episode"]), ("unknown", None, 3))

    def test_a_whole_season_not_out_yet_on_the_devices_day(self):
        facts = _facts([2, 8, "2026-12-16"], seasons=[(1, 10), (2, 8)])
        eve = date(2026, 12, 15)
        self.assertEqual(self._short(_row(1, 10), facts), ("behind", 8))
        self.assertEqual(self._short(_row(1, 10), facts, today=eve), ("unknown", None))
        # The first season's last two are out whatever the second's dates.
        self.assertEqual(self._short(_row(1, 8), facts, today=eve), ("behind", None))
        self.assertEqual(self._short(_row(2, 8), facts, today=eve), ("caught_up", 0))

    def test_not_known(self):
        for name, facts in (
            ("unknown to TMDB", {}), ("nothing aired", _facts()), ("a special aired last", _facts([0, 4, _ago(3)])),
        ):
            with self.subTest(name):
                self.assertEqual(self._status(_row(1, 1), facts),
                                 {"status": "unknown", "behind": None, "next": None, "ended": False})
        self.assertEqual(self._status(_row(1, 1), None),
                         {"status": "unchecked", "behind": None, "next": None, "ended": False})

    def test_a_known_next_date_is_kept_when_the_position_isnt(self):
        for name, last in (("nothing aired", None), ("a special aired last", [0, 4, _ago(3)])):
            with self.subTest(name):
                got = self._status(_row(2, 8), _facts(last, [3, 1, "2027-01-14"]))
                self.assertEqual((got["status"], got["next"]),
                                 ("unknown", {"season": 3, "episode": 1, "date": "2027-01-14"}))

    def test_stalled_needs_old_progress_and_an_old_episode(self):
        for updated, aired, expected in (
            (120, 365, "stalled"), (90, 90, "stalled"), (89, 365, "behind"),
            (400, 7, "behind"), (400, 89, "behind"),  # a new season after a long wait
        ):
            with self.subTest(updated=updated, aired=aired):
                self.assertEqual(self._short(_row(1, 1, updated), _facts([1, 6, _ago(aired)])), (expected, 5))
        # Caught up is never stalled.
        self.assertEqual(self._short(_row(1, 6, 400), _facts([1, 6, _ago(365)])), ("caught_up", 0))


class UpNextViewTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="upnext", password=PASSWORD)
        self.client.force_authenticate(user=self.user)

    def _track(self, show_id, season=1, episode=1, facts=None, user=None):
        EpisodeProgress.objects.create(
            user=user or self.user, show_id=show_id, season_number=season, episode_number=episode,
        )
        if facts is not None:
            show_cache().set(_show_key(show_id), facts, 600)

    def _aired(self, days=5):
        return (timezone.now().date() - timedelta(days=days)).isoformat()

    def test_signed_in_only(self):
        self.client.force_authenticate(user=None)
        self.assertEqual(self.client.get(URL).status_code, 401)

    @patch("userdata.tmdb_client._get")
    def test_item_shape_from_cached_facts(self, mock_get):
        self._track(1, 2, 5, _facts([2, 9, self._aired()], name="Severance"))
        body = self.client.get(URL).json()
        mock_get.assert_not_called()
        [item] = body["items"]
        self.assertTrue(item.pop("updatedAt"))
        self.assertEqual(item, {
            "id": 1, "title": "Severance", "posterPath": None, "season": 2, "episode": 5,
            "status": "behind", "behind": 4, "next": None, "ended": False,
        })
        self.assertEqual(body["pending"], 0)

    @patch("userdata.tmdb_client._get")
    def test_watched_shelved_and_other_users_shows_left_out(self, _mock_get):
        for show_id in (1, 2, 3):
            self._track(show_id, facts=_facts([1, 2, self._aired()]))
        WatchedEntry.objects.create(user=self.user, media_id=1, media_type="tv", title="W")
        AbandonedEntry.objects.create(user=self.user, media_id=2, media_type="tv", title="A")
        # A movie on the shelf with the same id hides nothing.
        AbandonedEntry.objects.create(user=self.user, media_id=3, media_type="movie", title="M")
        other = User.objects.create_user(username="other", password=PASSWORD)
        self._track(4, facts=_facts([1, 2, self._aired()]), user=other)
        self.assertEqual([i["id"] for i in self.client.get(URL).json()["items"]], [3])

    @patch("userdata.tmdb_client._get")
    def test_newest_update_first_and_limit_applies_after_the_shelf(self, _mock_get):
        for show_id in (1, 2, 3, 4):
            self._track(show_id, facts=_facts([1, 2, self._aired()]))
            EpisodeProgress.objects.filter(show_id=show_id).update(
                updated_at=timezone.now() - timedelta(hours=10 - show_id))
        AbandonedEntry.objects.create(user=self.user, media_id=4, media_type="tv", title="A")
        self.assertEqual([i["id"] for i in self.client.get(URL).json()["items"]], [3, 2, 1])
        self.assertEqual([i["id"] for i in self.client.get(URL, {"limit": 2}).json()["items"]], [3, 2])

    def test_limit_bounds(self):
        for bad in ("0", "501", "x", "-1", "1.5"):
            with self.subTest(bad):
                self.assertEqual(self.client.get(URL, {"limit": bad}).status_code, 400)
        self.assertEqual(self.client.get(URL, {"limit": 500}).json(), {"items": [], "pending": 0})

    @patch("userdata.tmdb_client._get")
    def test_many_uncached_shows_answer_in_parts(self, mock_get):
        mock_get.return_value = {"name": "Show", "last_episode_to_air": {
            "season_number": 1, "episode_number": 3, "air_date": self._aired()}}
        for show_id in range(1, 61):
            self._track(show_id)
        body = self.client.get(URL).json()
        self.assertEqual(mock_get.call_count, show_news.SHOW_NEWS_MAX_FETCH)
        self.assertEqual((len(body["items"]), body["pending"]), (60, 40))
        self.assertEqual(sum(1 for i in body["items"] if i["status"] == "behind"), 20)
        # Checking again fetches the next ones.
        self.assertEqual(self.client.get(URL).json()["pending"], 20)

    @patch("userdata.up_next_views.UP_NEXT_BUDGET_SECONDS", 0.3)
    @patch("userdata.tmdb_client._get")
    def test_slow_tmdb_stays_within_the_deadline(self, mock_get):
        release = threading.Event()

        def slow(*_args, **_kwargs):
            release.wait(5)
            return {"name": "Show"}
        mock_get.side_effect = slow
        for show_id in range(1, 61):
            self._track(show_id)
        started = time.monotonic()
        body = self.client.get(URL).json()
        elapsed = time.monotonic() - started
        release.set()
        wait_for(lambda: not show_news._late_pending)
        self.assertLess(elapsed, 2)
        self.assertEqual(body["pending"], 60)

    @patch("userdata.tmdb_client._get", side_effect=requests.ConnectionError("down"))
    def test_tmdb_down_lists_every_show_unchecked(self, _mock_get):
        self._track(1, 2, 5)
        body = self.client.get(URL).json()
        [item] = body["items"]
        self.assertEqual((item["title"], item["season"], item["episode"], item["status"]), ("", 2, 5, "unchecked"))
        self.assertEqual(body["pending"], 1)

    @patch("userdata.tmdb_client._get")
    def test_tmdb_down_keeps_expired_details(self, mock_get):
        self._track(1, 2, 5)
        mock_get.return_value = {"name": "Severance", "poster_path": "/p.jpg", "last_episode_to_air": {
            "season_number": 2, "episode_number": 9, "air_date": self._aired()}}
        self.client.get(URL)
        show_cache().delete(_show_key(1))  # its 6 hours passed
        mock_get.side_effect = requests.ConnectionError("down")
        body = self.client.get(URL).json()
        [item] = body["items"]
        self.assertEqual((item["title"], item["posterPath"], item["status"], item["behind"]),
                         ("Severance", "/p.jpg", "behind", 4))
        self.assertEqual(body["pending"], 0)

    @patch("userdata.tmdb_client._get")
    def test_a_show_tmdb_doesnt_know_isnt_pending(self, mock_get):
        self._track(1, facts={})
        body = self.client.get(URL).json()
        mock_get.assert_not_called()
        self.assertEqual((body["items"][0]["status"], body["pending"]), ("unknown", 0))

    @patch("userdata.tmdb_client._get")
    def test_facts_saved_before_seasons_were_kept_are_refetched(self, mock_get):
        self._track(1)
        old = {"name": "Old", "poster_path": None, "status": "", "last": None, "next": None}
        show_cache().set("show:v1:1", old, 600)
        mock_get.return_value = {"name": "New"}
        self.assertEqual(self.client.get(URL).json()["items"][0]["title"], "New")

    @patch("userdata.tmdb_client._get")
    def test_today_is_the_devices(self, _mock_get):
        # 23:30 UTC on the 16th: already the 17th in Tokyo.
        self._track(1, 1, 1, _facts([1, 1, "2026-12-09"], [1, 2, "2026-12-16"]))
        with patch("django.utils.timezone.now", return_value=datetime(2026, 12, 16, 23, 30, tzinfo=UTC)):
            utc = self.client.get(URL).json()["items"][0]
            tokyo = self.client.get(URL, HTTP_X_TIMEZONE="Asia/Tokyo").json()["items"][0]
        self.assertEqual((utc["status"], utc["next"]["date"]), ("caught_up", "2026-12-16"))
        self.assertEqual((tokyo["status"], tokyo["behind"]), ("behind", 1))

    def test_budget_fits_under_gunicorn_timeout(self):
        entrypoint = (Path(__file__).resolve().parents[2] / "docker-entrypoint.sh").read_text()
        match = re.search(r"gunicorn .*--timeout (\d+)", entrypoint)
        self.assertIsNotNone(match, "docker-entrypoint.sh must set gunicorn --timeout explicitly")
        self.assertLessEqual(up_next_views.UP_NEXT_BUDGET_SECONDS, int(match.group(1)) - 10)
