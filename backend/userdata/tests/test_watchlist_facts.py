"""watchlist-releases: movie facts and the digital-date rules, the watchlist's
items in the bell, and the calendar's releases from the watchlist.
tonight-filters: the facts the Watchlist page's filters judge by."""
import math
import re
import threading
import time
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from unittest.mock import patch

import requests
from django.conf import settings
from django.contrib.auth.models import User
from django.test import SimpleTestCase
from django.utils import timezone
from rest_framework.test import APITestCase

from userdata import library_limits, notifications_views, show_news, title_facts, watchlist_facts_views
from userdata.models import EpisodeProgress, MutedTitle, NotificationCheckpoint, WatchedEntry, WatchlistEntry
from userdata.tests.waiting import wait_for
from userdata.title_facts import _fetch_movie, _movie_key, digital_release, movie_cache
from userdata.watchlist_facts import watchlist_candidates

NEW_RELEASES = "/api/notifications/new-releases/"
MARK_SEEN = "/api/notifications/mark-seen/"
UPCOMING = "/api/watchlist/upcoming/"
FACTS = "/api/watchlist/facts/"
PASSWORD = "Xk9#mQ2vTz8p"


def _day(offset):
    return (timezone.now().date() + timedelta(days=offset)).isoformat()


def _dates(**regions):
    """`release_dates` from {region: [(type, day)]}."""
    return {"results": [
        {"iso_3166_1": region, "release_dates": [{"type": t, "release_date": f"{d}T00:00:00.000Z"} for t, d in listed]}
        for region, listed in regions.items()
    ]}


def _movie(title="Film", release_date="2026-01-01", **extra):
    """A TMDB /movie/{id} answer."""
    return {"title": title, "poster_path": "/p.jpg", "release_date": release_date, "runtime": 100,
            "genres": [{"id": 18, "name": "Drama"}], **extra}


def _movie_facts(name="Film", digital=None, cinema=None, first="2026-01-01", **extra):
    return {"name": name, "poster_path": None, "first": first, "minutes": 100, "genres": [18],
            "cinema": cinema or {}, "digital": digital or {}, "services": {}, **extra}


def _show_facts(name="Show", last=None, next_=None, **extra):
    return {"name": name, "poster_path": None, "status": "Returning Series", "last": last, "next": next_,
            "seasons": [], "genres": [18], "minutes": 40, "services": {}, **extra}


def _not_found():
    response = requests.Response()
    response.status_code = 404
    return requests.HTTPError(response=response)


def _gunicorn_timeout():
    entrypoint = (Path(__file__).resolve().parents[2] / "docker-entrypoint.sh").read_text(encoding="utf-8")
    return int(re.search(r"gunicorn .*--timeout (\d+)", entrypoint).group(1))


class MovieFactsTests(SimpleTestCase):
    @patch("userdata.tmdb_client._get")
    def test_keeps_the_earliest_day_per_region(self, mock_get):
        mock_get.return_value = _movie(
            release_dates=_dates(DE=[(4, "2026-03-12"), (4, "2026-01-28"), (3, "2025-12-25"), (2, "2025-12-20")],
                                 US=[(1, "2025-11-01"), (5, "2026-02-02")]),
            **{"watch/providers": {"results": {
                "DE": {"flatrate": [{"provider_id": 8}], "ads": [{"provider_id": 3}], "rent": [{"provider_id": 2}]},
                "US": {"buy": [{"provider_id": 2}]},
            }}},
        )
        self.assertEqual(_fetch_movie(1), {
            # The US premiere (type 1) isn't a release: the first is DE's limited one.
            "name": "Film", "poster_path": "/p.jpg", "first": "2025-12-20", "minutes": 100, "genres": [18],
            "cinema": {"DE": "2025-12-20"}, "digital": {"DE": "2026-01-28"}, "services": {"DE": [3, 8], "US": []},
        })
        mock_get.assert_called_once_with("/movie/1", {"append_to_response": "release_dates,watch/providers"})

    @patch("userdata.tmdb_client._get")
    def test_a_festival_premiere_years_before_doesnt_make_the_digital_release_old(self, mock_get):
        mock_get.return_value = _movie(
            release_date="2024-01-20", release_dates=_dates(US=[(1, "2024-01-20"), (4, "2026-03-10")]),
        )
        facts = _fetch_movie(1)
        self.assertEqual(facts["first"], "2026-03-10")
        self.assertEqual(digital_release(facts, "US"), (date(2026, 3, 10), "US"))
        # An old film's re-release is still one: its old release counts.
        mock_get.return_value = _movie(release_dates=_dates(US=[(3, "1999-10-15"), (4, "2026-03-10")]))
        self.assertIsNone(digital_release(_fetch_movie(1), "US"))
        # Only a premiere listed: TMDB's own release day stands in.
        mock_get.return_value = _movie(release_date="2025-05-01", release_dates=_dates(FR=[(1, "2025-05-01")]))
        self.assertEqual(_fetch_movie(1)["first"], "2025-05-01")

    @patch("userdata.tmdb_client._get")
    def test_malformed_parts_are_unknown(self, mock_get):
        for bad in (None, "x", 5, [], {"results": None}, {"results": "x"}, {"results": [None, {"iso_3166_1": 1}]},
                    {"results": [{"iso_3166_1": "US", "release_dates": [None, {"type": 4}, {
                        "type": 4, "release_date": "2026-02-30T00:00:00.000Z"}]}]}):
            with self.subTest(bad):
                mock_get.return_value = {
                    "title": "Film", "release_date": "", "runtime": 0, "genres": None, "release_dates": bad,
                    "watch/providers": bad,
                }
                facts = _fetch_movie(1)
                self.assertEqual(
                    (facts["first"], facts["minutes"], facts["genres"], facts["cinema"], facts["digital"],
                     facts["services"]),
                    (None, None, [], {}, {}, None),
                )

    def _fetch(self, ids=(1,)):
        return title_facts.FETCHER.fetch(list(ids), time.monotonic() + 5, 20)

    @patch("userdata.tmdb_client._get")
    def test_saved_for_everyone_and_a_404_settles(self, mock_get):
        mock_get.return_value = _movie()
        self._fetch()
        mock_get.reset_mock()
        self.assertEqual(self._fetch()[1]["name"], "Film")
        mock_get.assert_not_called()
        mock_get.side_effect = _not_found()
        self.assertEqual(self._fetch([2]), {2: {}})

    @patch("userdata.tmdb_client._get")
    def test_a_failure_isnt_saved_and_the_expired_copy_answers(self, mock_get):
        mock_get.side_effect = requests.ConnectionError("down")
        self.assertEqual(self._fetch(), {})
        mock_get.side_effect = None
        mock_get.return_value = _movie()
        self.assertIn(1, self._fetch())
        movie_cache().delete(_movie_key(1))  # its 24 hours passed
        mock_get.side_effect = requests.ConnectionError("down")
        self.assertEqual(self._fetch()[1]["name"], "Film")


class DigitalReleaseTests(SimpleTestCase):
    def test_rules(self):
        for name, region, digital, first, expected in (
            ("own region", "DE", {"DE": "2026-01-28", "US": "2026-01-01"}, "2025-12-01", (date(2026, 1, 28), "DE")),
            ("US fallback", "IN", {"US": "2026-01-01"}, "2025-12-01", (date(2026, 1, 1), "US")),
            ("no date", "IN", {"DE": "2026-01-01"}, "2025-12-01", None),
            ("released again", "US", {"US": "2026-05-12"}, "1999-10-15", None),
            # Its own date is a re-release: the US one isn't asked instead.
            ("own released again", "DE", {"DE": "2026-05-12", "US": "2001-01-01"}, "1999-10-15", None),
            ("two years exactly", "US", {"US": "2026-01-01"}, "2024-01-01", (date(2026, 1, 1), "US")),
            ("just past two years", "US", {"US": "2026-01-03"}, "2024-01-01", None),
            ("first unknown", "US", {"US": "2026-01-01"}, None, (date(2026, 1, 1), "US")),
        ):
            with self.subTest(name):
                self.assertEqual(digital_release(_movie_facts(digital=digital, first=first), region), expected)
        self.assertIsNone(digital_release({}, "US"))


class _WatchlistCase(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="saver", password=PASSWORD)
        self.client.force_authenticate(user=self.user)

    def _add(self, media_id, facts=None, media_type="movie", days_ago=60, **extra):
        entry = WatchlistEntry.objects.create(
            user=self.user, media_id=media_id, media_type=media_type, title=f"T{media_id}",
            added_at=timezone.now() - timedelta(days=days_ago), **extra,
        )
        if facts is not None:
            (title_facts if media_type == "movie" else show_news).FETCHER.save({media_id: facts})
        return entry


class CandidatesTests(_WatchlistCase):
    def test_pinned_then_newest_without_watched_or_muted(self):
        now = timezone.now()
        self._add(1, days_ago=1)
        self._add(2, days_ago=50, pinned_at=now - timedelta(days=2))
        self._add(3, days_ago=60, pinned_at=now - timedelta(days=1))
        self._add(4, days_ago=3)
        self._add(5)
        WatchedEntry.objects.create(user=self.user, media_id=5, media_type="movie", title="W")
        # The show with the watched movie's id is another title.
        self._add(5, media_type="tv", days_ago=5)
        MutedTitle.objects.create(user=self.user, media_id=4, media_type="movie", title="M")
        other = User.objects.create_user(username="other", password=PASSWORD)
        WatchlistEntry.objects.create(user=other, media_id=9, media_type="movie", title="O")

        def ids(**kwargs):
            return [(e.media_id, e.media_type) for e in watchlist_candidates(self.user, 10, **kwargs)]
        self.assertEqual(ids(), [(3, "movie"), (2, "movie"), (1, "movie"), (4, "movie"), (5, "tv")])
        self.assertEqual(ids(unmuted=True), [(3, "movie"), (2, "movie"), (1, "movie"), (5, "tv")])
        self.assertEqual([e.media_id for e in watchlist_candidates(self.user, 2)], [3, 2])


@patch("userdata.tmdb_client._get")
class BellTests(_WatchlistCase):
    def setUp(self):
        super().setUp()
        NotificationCheckpoint.objects.create(user=self.user, last_seen_at=timezone.now(), seen_items=[])

    def _items(self, region="US"):
        return self.client.get(NEW_RELEASES, {"region": region}).data["items"]

    def test_digital_release(self, mock_get):
        self._add(1, _movie_facts("Dune", digital={"DE": _day(-2)}, first=_day(-100)))
        [item] = self._items("DE")
        mock_get.assert_not_called()
        self.assertEqual(
            (item["kind"], item["id"], item["type"], item["title"], item["releaseDate"], item["usDate"],
             item["isUnread"]),
            ("digital", 1, "movie", "Dune", _day(-2), False, True),
        )
        self.assertEqual(self._items("US"), [])

    def test_window_and_added_after_rule(self, _mock_get):
        self._add(1, _movie_facts(digital={"US": _day(-31)}, first=_day(-100)))  # too long ago
        self._add(2, _movie_facts(digital={"US": _day(2)}, first=_day(-100)))  # not yet
        self._add(3, _movie_facts(digital={"US": _day(-10)}, first=_day(-100)), days_ago=5)  # already out
        self._add(4, _movie_facts(digital={"US": _day(-10)}, first=_day(-100)), days_ago=10)  # same day
        self.assertEqual([i["id"] for i in self._items()], [4])

    def test_watched_and_muted_give_nothing(self, _mock_get):
        for media_id in (1, 2):
            self._add(media_id, _movie_facts(digital={"US": _day(-2)}, first=_day(-100)))
        WatchedEntry.objects.create(user=self.user, media_id=1, media_type="movie", title="W")
        MutedTitle.objects.create(user=self.user, media_id=2, media_type="movie", title="M")
        self.assertEqual(self._items(), [])

    def test_seen_us_date_then_the_regions_own_is_news(self, mock_get):
        self._add(1, _movie_facts(digital={"US": _day(-5)}, first=_day(-100)))
        self.assertTrue(self._items("IN")[0]["usDate"])
        self.client.post(f"{MARK_SEEN}?region=IN")
        mock_get.assert_not_called()
        self.assertFalse(self._items("IN")[0]["isUnread"])
        movie_cache().set(_movie_key(1), _movie_facts(digital={"US": _day(-5), "IN": _day(-1)}, first=_day(-100)), 600)
        [item] = self._items("IN")
        self.assertEqual((item["usDate"], item["isUnread"]), (False, True))

    def test_season_start_once_for_a_tracked_show(self, _mock_get):
        facts = _show_facts("New Show", next_=[1, 1, _day(7)])
        self._add(1, facts, media_type="tv")
        [item] = self._items()
        self.assertEqual((item["kind"], item["season"], item["title"]), ("season", 1, "New Show"))
        self.client.post(MARK_SEEN)
        # Tracked as well: the same item, still seen.
        EpisodeProgress.objects.create(user=self.user, show_id=1, season_number=1, episode_number=1)
        [item] = self._items()
        self.assertFalse(item["isUnread"])

    def test_mid_season_and_started_shows_give_nothing(self, _mock_get):
        self._add(1, _show_facts(next_=[1, 5, _day(3)]), media_type="tv")
        self._add(2, _show_facts(next_=[2, 1, _day(-1)]), media_type="tv")
        self.assertEqual(self._items(), [])

    def test_at_most_ten_fetches_pinned_first(self, mock_get):
        mock_get.side_effect = lambda path, *a, **k: _movie() if path.startswith("/movie/") else {"name": "S"}
        for media_id in range(1, 41):
            self._add(media_id, media_type="movie" if media_id % 2 else "tv", days_ago=media_id,
                      pinned_at=timezone.now() if media_id == 40 else None)
        self._items()
        paths = [call.args[0] for call in mock_get.call_args_list]
        self.assertEqual(len(paths), notifications_views.WATCHLIST_MAX_FETCH)
        self.assertIn("/tv/40", paths)
        self.assertIn("/movie/1", paths)
        self.assertNotIn("/tv/10", paths)

    @patch("userdata.notifications_views.NOTIFICATIONS_BUDGET_SECONDS", 0.5)
    def test_shares_the_polls_deadline(self, mock_get):
        # The poll's own budget is pinned under --timeout by test_notifications.
        release = threading.Event()

        def slow(*_args, **_kwargs):
            release.wait(5)
            return _movie()
        mock_get.side_effect = slow
        EpisodeProgress.objects.create(user=self.user, show_id=50, season_number=1, episode_number=1)
        self._add(1)
        self._add(2, media_type="tv")
        started = time.monotonic()
        res = self.client.get(NEW_RELEASES)
        elapsed = time.monotonic() - started
        release.set()
        wait_for(lambda: not title_facts._late_pending and not show_news._late_pending)
        self.assertEqual(res.status_code, 200)
        self.assertLess(elapsed, 1.5)

    def test_a_show_tracked_and_on_the_watchlist_is_fetched_and_shown_once(self, mock_get):
        mock_get.return_value = {"name": "Both", "next_episode_to_air": {
            "season_number": 2, "episode_number": 1, "air_date": _day(5)}}
        EpisodeProgress.objects.create(user=self.user, show_id=7, season_number=1, episode_number=1)
        self._add(7, media_type="tv")
        self.assertEqual([(i["id"], i["kind"]) for i in self._items()], [(7, "season")])
        mock_get.assert_called_once()

    def test_mark_seen_reads_a_show_tracked_and_on_the_watchlist_once(self, mock_get):
        self._add(7, _show_facts("Both", next_=[2, 1, _day(5)]), media_type="tv")
        EpisodeProgress.objects.create(user=self.user, show_id=7, season_number=1, episode_number=1)
        with patch.object(show_news.FETCHER, "cached", wraps=show_news.FETCHER.cached) as cached:
            self.assertEqual(self.client.post(MARK_SEEN).status_code, 204)
        cached.assert_called_once_with([7])
        mock_get.assert_not_called()
        self.assertFalse(self._items()[0]["isUnread"])

    def test_tmdb_down_doesnt_fail_the_poll(self, mock_get):
        mock_get.side_effect = requests.ConnectionError("down")
        self._add(1)
        self.assertEqual(self._items(), [])

    def test_region_is_checked(self, _mock_get):
        for bad in ("us", "USA", "U1", "US,DE", "1"):
            with self.subTest(bad):
                self.assertEqual(self.client.get(NEW_RELEASES, {"region": bad}).status_code, 400)
                self.assertEqual(self.client.post(f"{MARK_SEEN}?region={bad}").status_code, 400)
        self.assertEqual(self.client.get(NEW_RELEASES).status_code, 200)

    def test_added_day_is_the_devices(self, _mock_get):
        # Added 23:30 UTC, already the next day in Kolkata: out the day before.
        out = timezone.now().date() - timedelta(days=5)
        entry = self._add(1, _movie_facts(digital={"US": out.isoformat()}, first=_day(-100)))
        entry.added_at = datetime(out.year, out.month, out.day, 23, 30, tzinfo=UTC)
        entry.save()
        self.assertEqual(len(self.client.get(NEW_RELEASES, HTTP_X_TIMEZONE="UTC").data["items"]), 1)
        self.assertEqual(self.client.get(NEW_RELEASES, HTTP_X_TIMEZONE="Asia/Kolkata").data["items"], [])


@patch("userdata.tmdb_client._get")
class UpcomingTests(_WatchlistCase):
    def _get(self, region="US", **extra):
        return self.client.get(UPCOMING, {"from": _day(0), "to": _day(7), "region": region, **extra})

    def test_signed_in_only(self, _mock_get):
        self.client.force_authenticate(user=None)
        self.assertEqual(self._get().status_code, 401)

    def test_items(self, mock_get):
        self._add(1, _movie_facts("Digital", digital={"US": _day(3)}, first=_day(-100)), vote_average=7.5)
        self._add(2, _movie_facts("Cinema", cinema={"DE": _day(1)}, digital={"DE": _day(5)}, first=_day(0)))
        self._add(3, _show_facts("Weekly", last=[2, 4, _day(-6)], next_=[2, 5, _day(2)]), media_type="tv")
        self._add(4, _show_facts("Airs Today", last=[1, 8, _day(0)], next_=[1, 9, _day(6)]), media_type="tv")
        self._add(5, _movie_facts("Later", digital={"US": _day(8)}, first=_day(-100)))
        self._add(6, {})  # TMDB doesn't know it: settled, not unchecked
        body = self._get("DE").json()
        mock_get.assert_not_called()
        self.assertEqual(body["unchecked"], 0)
        self.assertEqual(
            [(i["title"], i["kind"], i["usDate"], i["season"], i["episode"]) for i in body["items"]],
            [("Airs Today", "episode", False, 1, 8), ("Cinema", "cinema", False, None, None),
             ("Weekly", "episode", False, 2, 5), ("Digital", "digital", True, None, None)],
        )
        self.assertEqual(body["items"][3], {
            "id": 1, "type": "movie", "title": "Digital", "posterPath": None, "voteAverage": 7.5,
            "releaseDate": _day(3), "kind": "digital", "usDate": True, "season": None, "episode": None,
        })

    def test_watched_titles_left_out(self, _mock_get):
        self._add(1, _movie_facts(digital={"US": _day(3)}, first=_day(-100)))
        WatchedEntry.objects.create(user=self.user, media_id=1, media_type="movie", title="W")
        self.assertEqual(self._get().json(), {"items": [], "unchecked": 0, "next": None})

    @patch("userdata.watchlist_facts_views.WATCHLIST_FACTS_MAX_TITLES", 1)
    def test_pages(self, _mock_get):
        self._add(1, _movie_facts("Older", digital={"US": _day(3)}, first=_day(-100)), days_ago=9)
        self._add(2, _movie_facts("Newer", digital={"US": _day(4)}, first=_day(-100)), days_ago=1)
        first = self._get().json()
        self.assertEqual(([i["title"] for i in first["items"]], first["next"]), (["Newer"], 1))
        last = self._get(offset=first["next"]).json()
        self.assertEqual(([i["title"] for i in last["items"]], last["next"]), (["Older"], None))

    def test_query_is_checked(self, _mock_get):
        for bad in ({"to": _day(-1)}, {"to": _day(40)}, {"from": "x"}, {"region": "usa"}, {"region": ""},
                    {"offset": -1}, {"offset": "x"}):
            with self.subTest(bad):
                self.assertEqual(self._get(**bad).status_code, 400)
        self.assertEqual(self.client.get(UPCOMING).status_code, 400)
        self.assertEqual(self.client.get(UPCOMING, {"from": _day(0), "to": _day(7)}).status_code, 200)

    @patch("userdata.watchlist_facts_views.WATCHLIST_FACTS_MAX_FETCH", 20)
    def test_checks_a_limited_number_at_a_time(self, mock_get):
        mock_get.return_value = _movie()
        for media_id in range(1, 61):
            self._add(media_id)
        self.assertEqual(self._get().json()["unchecked"], 40)
        self.assertEqual(mock_get.call_count, 20)
        self.assertEqual(self._get().json()["unchecked"], 20)

    @patch("userdata.watchlist_facts_views.WATCHLIST_FACTS_BUDGET_SECONDS", 0.3)
    def test_slow_tmdb_stays_within_the_deadline(self, mock_get):
        release = threading.Event()

        def slow(*_args, **_kwargs):
            release.wait(5)
            return _movie()
        mock_get.side_effect = slow
        self._add(1)
        self._add(2, _movie_facts("Saved", digital={"US": _day(3)}, first=_day(-100)))
        started = time.monotonic()
        body = self._get().json()
        elapsed = time.monotonic() - started
        release.set()
        wait_for(lambda: not title_facts._late_pending)
        self.assertLess(elapsed, 2)
        self.assertEqual(([i["title"] for i in body["items"]], body["unchecked"]), (["Saved"], 1))


@patch("userdata.tmdb_client._get")
class FactsTests(_WatchlistCase):
    def _get(self, region="US"):
        return self.client.get(FACTS, {"region": region})

    def test_signed_in_only(self, _mock_get):
        self.client.force_authenticate(user=None)
        self.assertEqual(self._get().status_code, 401)

    def test_own_unwatched_titles_with_the_regions_services(self, mock_get):
        self._add(1, _movie_facts(services={"DE": [8, 9], "US": [15]}))
        self._add(2, _show_facts(services=None), media_type="tv")
        self._add(3, {})  # TMDB doesn't know it
        self._add(4, _movie_facts())
        WatchedEntry.objects.create(user=self.user, media_id=4, media_type="movie", title="W")
        other = User.objects.create_user(username="other", password=PASSWORD)
        WatchlistEntry.objects.create(user=other, media_id=9, media_type="movie", title="O")
        title_facts.FETCHER.save({9: _movie_facts()})
        body = self._get("DE").json()
        mock_get.assert_not_called()
        self.assertEqual(body["unchecked"], 0)
        self.assertCountEqual(body["items"], [
            {"id": 1, "type": "movie", "minutes": 100, "genres": [18], "services": [8, 9], "gone": False},
            {"id": 2, "type": "tv", "minutes": 40, "genres": [18], "services": None, "gone": False},
            {"id": 3, "type": "movie", "minutes": None, "genres": [], "services": None, "gone": True},
        ])
        # On no service there, which is known.
        services = {i["id"]: i["services"] for i in self._get("FR").json()["items"]}
        self.assertEqual(services[1], [])

    @patch("userdata.watchlist_facts_views.WATCHLIST_FACTS_MAX_FETCH", 20)
    def test_partly_saved(self, mock_get):
        mock_get.return_value = _movie()
        for media_id in range(1, 51):
            self._add(media_id, _movie_facts() if media_id <= 10 else None)
        body = self._get().json()
        self.assertEqual((len(body["items"]), body["unchecked"]), (30, 20))
        self.assertEqual(mock_get.call_count, 20)

    @patch("userdata.watchlist_facts_views.WATCHLIST_FACTS_MAX_TITLES", 3)
    def test_one_page_at_a_time_pinned_first(self, mock_get):
        mock_get.return_value = _movie()
        for media_id in range(1, 6):
            self._add(media_id, None if media_id == 4 else _movie_facts(), days_ago=media_id,
                      pinned_at=timezone.now() if media_id == 5 else None)
        first = self._get().json()
        self.assertEqual(([i["id"] for i in first["items"]], first["unchecked"], first["next"]), ([5, 1, 2], 0, 3))
        mock_get.assert_not_called()  # the page past this one is left for its own request
        last = self.client.get(FACTS, {"region": "US", "offset": 3}).json()
        self.assertEqual(([i["id"] for i in last["items"]], last["next"]), ([3, 4], None))
        mock_get.assert_called_once()
        self.assertEqual(self.client.get(FACTS, {"offset": -1}).status_code, 400)

    def test_services_are_saved_apart_and_a_lost_row_is_fetched_again(self, mock_get):
        mock_get.return_value = _movie(**{"watch/providers": {"results": {"US": {"flatrate": [{"provider_id": 8}]}}}})
        self._add(1)
        self.assertEqual(self._get().json()["items"][0]["services"], [8])
        # What the bell and Up Next read holds no services.
        self.assertNotIn("services", title_facts.FETCHER.cached([1])[1])
        self.assertEqual(self._get().json()["items"][0]["services"], [8])
        mock_get.assert_called_once()
        movie_cache().delete(f"{_movie_key(1)}:aside")
        self.assertEqual(self._get().json()["items"][0]["services"], [8])
        self.assertEqual(mock_get.call_count, 2)

    def test_expired_facts_keep_their_services_from_the_one_shared_entry(self, mock_get):
        mock_get.return_value = _movie(**{"watch/providers": {"results": {"US": {"flatrate": [{"provider_id": 8}]}}}})
        self._add(1)
        self._get()
        movie_cache().delete(_movie_key(1))  # expired: the kept copy answers, with the value's services
        mock_get.side_effect = requests.ConnectionError("down")
        self.assertEqual(self._get().json()["items"][0]["services"], [8])
        self.assertIsNone(movie_cache().get(f"{_movie_key(1)}:kept:aside"))  # three entries, not four

    def test_tmdb_down_answers_with_the_saved_facts(self, mock_get):
        mock_get.side_effect = requests.ConnectionError("down")
        self._add(1, _movie_facts())
        self._add(2)
        res = self._get()
        self.assertEqual(res.status_code, 200)
        self.assertEqual(([i["id"] for i in res.json()["items"]], res.json()["unchecked"]), ([1], 1))

    def test_region_is_checked(self, _mock_get):
        for bad in ("us", "USA", ""):
            with self.subTest(bad):
                self.assertEqual(self._get(bad).status_code, 400)


class BudgetTests(SimpleTestCase):
    def test_a_full_watchlist_can_be_walked_within_a_minute(self):
        pages = math.ceil(library_limits.LIMITS["watchlist"][0] / watchlist_facts_views.WATCHLIST_FACTS_MAX_TITLES)
        for scope in ("watchlist_upcoming", "watchlist_facts"):
            count, period = settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"][scope].split("/")
            self.assertEqual(period, "min")
            self.assertGreaterEqual(int(count), pages)

    def test_budget_fits_under_gunicorn_timeout(self):
        self.assertLessEqual(watchlist_facts_views.WATCHLIST_FACTS_BUDGET_SECONDS + 10, _gunicorn_timeout())
