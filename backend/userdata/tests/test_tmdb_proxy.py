import ipaddress
import json
import re
import socket
import threading
import time
from pathlib import Path
from typing import ClassVar
from unittest.mock import Mock, patch

import requests
from django.contrib.auth.models import User
from django.conf import settings
from django.core.cache import cache, caches
from django.db import Error as DatabaseError
from django.test import SimpleTestCase
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from userdata import tmdb_client, tmdb_proxy_views


@patch.object(tmdb_proxy_views.TmdbProxyThrottle, "rate", "2/min", create=True)
@patch("userdata.tmdb_proxy_views._session.get")
class TmdbProxyThrottleIdentityTests(APITestCase):
    """The TMDB client sends the JWT, so users behind one NAT get their own bucket."""

    NAT = str(ipaddress.IPv4Address(3000))  # synthetic: one shared public address

    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)

    def _get(self, token=None):
        headers = {"REMOTE_ADDR": self.NAT}
        if token:
            headers["HTTP_AUTHORIZATION"] = f"Bearer {token}"
        return self.client.get("/api/tmdb/movie/550", **headers).status_code

    def _token(self, username):
        user = User.objects.create_user(username=username, password="Xk9#mQ2vTz8p")
        return str(RefreshToken.for_user(user).access_token)

    def _ok(self, mock_get):
        mock_get.return_value = Mock(status_code=200, **{"json.return_value": {"id": 550}})

    def test_signed_in_users_on_one_ip_have_separate_buckets(self, mock_get):
        self._ok(mock_get)
        alice, bob = self._token("alice"), self._token("bob")
        self.assertEqual([self._get(alice) for _ in range(3)], [200, 200, 429])
        self.assertEqual([self._get(bob) for _ in range(2)], [200, 200])

    def test_signed_out_requests_share_the_ip_bucket(self, mock_get):
        self._ok(mock_get)
        self.assertEqual([self._get() for _ in range(3)], [200, 200, 429])


class TmdbProxyTests(APITestCase):
    @patch("userdata.tmdb_proxy_views._session.get")
    def test_connection_failure_returns_clean_502(self, mock_get):
        mock_get.side_effect = requests.ConnectionError("boom")

        res = self.client.get("/api/tmdb/movie/550")

        self.assertEqual(res.status_code, status.HTTP_502_BAD_GATEWAY)
        self.assertEqual(res.json(), {"error": "TMDB request failed."})

    @patch("userdata.tmdb_proxy_views._session.get")
    def test_successful_request_is_passed_through(self, mock_get):
        mock_response = Mock()
        mock_response.json.return_value = {"id": 550, "title": "Fight Club"}
        mock_response.status_code = 200
        mock_get.return_value = mock_response

        res = self.client.get("/api/tmdb/movie/550")

        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.json(), {"id": 550, "title": "Fight Club"})

    @patch("userdata.tmdb_proxy_views._session.get")
    def test_unresponsive_tmdb_returns_502_with_bounded_timeout(self, mock_get):
        mock_get.side_effect = requests.ReadTimeout("no response")

        res = self.client.get("/api/tmdb/movie/550")

        self.assertEqual(res.status_code, status.HTTP_502_BAD_GATEWAY)
        self.assertEqual(
            mock_get.call_args.kwargs["timeout"],
            tmdb_proxy_views.TMDB_TIMEOUT,
        )


def _gunicorn_timeout():
    entrypoint = (Path(__file__).resolve().parents[2] / "docker-entrypoint.sh").read_text()
    match = re.search(r"gunicorn .*--timeout (\d+)", entrypoint)
    assert match, "docker-entrypoint.sh must set gunicorn --timeout explicitly"
    return int(match.group(1))


class TmdbProxyTimeBudgetTests(SimpleTestCase):
    def test_deadline_fits_under_gunicorn_timeout(self):
        # 5s headroom for the view itself, JSON parsing, and the response write.
        self.assertLessEqual(tmdb_proxy_views.PROXY_DEADLINE_SECONDS, _gunicorn_timeout() - 5)

    def test_session_uses_the_budgeted_retry(self):
        adapter = tmdb_proxy_views._session.get_adapter("https://api.themoviedb.org/3/movie/550")
        self.assertIs(adapter.max_retries, tmdb_client.RETRY)
        self.assertIs(tmdb_proxy_views._session, tmdb_client._session)  # one session for every TMDB call


class TmdbProxyDeadlineTests(APITestCase):
    """The bound is elapsed time for the whole call, not a model of attempts."""

    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        caches["tmdb"].clear()

    @patch.object(tmdb_proxy_views, "PROXY_DEADLINE_SECONDS", 0.3)
    def test_hanging_fetch_returns_502_within_the_deadline_and_isnt_cached(self):
        release = threading.Event()
        self.addCleanup(release.set)
        with patch("userdata.tmdb_proxy_views._session.get", side_effect=lambda *a, **k: release.wait(10)):
            started = time.monotonic()
            res = self.client.get("/api/tmdb/movie/550")
        self.assertEqual(res.status_code, status.HTTP_502_BAD_GATEWAY)
        self.assertLess(time.monotonic() - started, 2)
        self.assertEqual(caches["tmdb"].get(tmdb_proxy_views._cache_key("movie/550", [])), None)

    @patch.object(tmdb_proxy_views, "PROXY_DEADLINE_SECONDS", 0.5)
    def test_connect_hanging_on_every_resolved_address_still_returns_502_in_time(self):
        # The real urllib3 connect loop: four addresses, each attempt slow to
        # fail. Attempts x addresses x delay is well past the deadline.
        addresses = [str(ipaddress.IPv4Address(4000 + i)) for i in range(4)]
        infos = [(socket.AF_INET, socket.SOCK_STREAM, 6, "", (a, 443)) for a in addresses]
        tried = []
        done = threading.Event()
        real_get = tmdb_proxy_views._session.get
        real_getaddrinfo, real_connect = socket.getaddrinfo, socket.socket.connect

        # Only the TMDB call's own thread gets the fakes; anything else in the
        # test process that resolves or connects keeps the real functions.
        def in_tmdb_thread():
            return threading.current_thread().name.startswith("tmdb-proxy")

        def fake_getaddrinfo(*args, **kwargs):
            return infos if in_tmdb_thread() else real_getaddrinfo(*args, **kwargs)

        def slow_connect(sock, addr):
            if not in_tmdb_thread():
                return real_connect(sock, addr)
            tried.append(addr[0])
            time.sleep(0.2)
            raise TimeoutError("timed out")

        def tracked_get(*args, **kwargs):
            try:
                return real_get(*args, **kwargs)
            finally:
                done.set()

        # Load the URLconf and its view modules (scikit-learn, scipy) first: a
        # cold import on the first request takes seconds and isn't the call's time.
        self.assertEqual(self.client.get("/api/tmdb/movie/..").status_code, 400)
        # The shared session may already hold a kept-alive TMDB connection from
        # an earlier call in this process; reusing it would skip the connect.
        pool = tmdb_proxy_views._session.get_adapter("https://").poolmanager
        pool.clear()
        self.addCleanup(pool.clear)
        with patch("socket.getaddrinfo", fake_getaddrinfo), \
                patch("socket.socket.connect", slow_connect), \
                patch("userdata.tmdb_proxy_views._session.get", side_effect=tracked_get):
            started = time.monotonic()
            res = self.client.get("/api/tmdb/movie/550")
            elapsed = time.monotonic() - started
            # Keep the fakes in place until the abandoned call has finished, so
            # it can never reach the real network.
            self.assertTrue(done.wait(15))

        self.assertEqual(res.status_code, status.HTTP_502_BAD_GATEWAY)
        self.assertLess(elapsed, 2)
        self.assertGreaterEqual(len(set(tried)), 2)  # it really walked the addresses


@patch("userdata.tmdb_proxy_views._session.get")
class TmdbProxyCacheTests(APITestCase):
    """Successful responses are reused across requests and users (tmdb-proxy-cache spec)."""

    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)

    def _ok(self, mock_get, body=None, status_code=200):
        mock_get.return_value = Mock(status_code=status_code, **{"json.return_value": body or {"id": 550}})

    def test_repeat_request_is_served_from_the_cache(self, mock_get):
        self._ok(mock_get, {"id": 550, "title": "Fight Club"})
        first = self.client.get("/api/tmdb/movie/550?append_to_response=credits")
        second = self.client.get("/api/tmdb/movie/550?append_to_response=credits")
        self.assertEqual(mock_get.call_count, 1)
        self.assertEqual((second.status_code, second.json()), (200, {"id": 550, "title": "Fight Club"}))
        self.assertEqual((first["X-Cache"], second["X-Cache"]), ("MISS", "HIT"))

    def test_different_params_are_fetched_separately(self, mock_get):
        self._ok(mock_get)
        self.client.get("/api/tmdb/discover/movie?page=1")
        self.client.get("/api/tmdb/discover/movie?page=2")
        self.assertEqual(mock_get.call_count, 2)

    def test_client_api_key_does_not_split_or_poison_the_key(self, mock_get):
        self._ok(mock_get)
        self.client.get("/api/tmdb/movie/550")
        self.client.get("/api/tmdb/movie/550?api_key=abc")
        self.assertEqual(mock_get.call_count, 1)

    def test_error_responses_are_not_cached(self, mock_get):
        for code in (404, 429, 500):
            mock_get.reset_mock()
            self._ok(mock_get, {"status_code": 34}, status_code=code)
            self.assertEqual(self.client.get(f"/api/tmdb/movie/{code}").status_code, code)
            self._ok(mock_get)
            self.assertEqual(self.client.get(f"/api/tmdb/movie/{code}").status_code, 200)
            self.assertEqual(mock_get.call_count, 2, code)

    def test_upstream_failure_is_not_cached(self, mock_get):
        mock_get.side_effect = requests.ConnectionError("boom")
        self.assertEqual(self.client.get("/api/tmdb/movie/550").status_code, 502)
        mock_get.side_effect = None
        self._ok(mock_get)
        self.assertEqual(self.client.get("/api/tmdb/movie/550").status_code, 200)
        self.assertEqual(mock_get.call_count, 2)

    def test_session_id_bypasses_the_cache(self, mock_get):
        self._ok(mock_get)
        for params in ({"session_id": "S"}, {"guest_session_id": "G"}):
            mock_get.reset_mock()
            a = self.client.get("/api/tmdb/movie/550/account_states", params)
            self.client.get("/api/tmdb/movie/550/account_states", params)
            self.assertEqual(mock_get.call_count, 2, params)
            self.assertEqual(a["X-Cache"], "BYPASS")
        key = tmdb_proxy_views._cache_key("movie/550/account_states", [("session_id", "S")])
        self.assertIsNone(caches["tmdb"].get(key))

    def test_account_paths_bypass_the_cache(self, mock_get):
        self._ok(mock_get)
        self.client.get("/api/tmdb/account")
        self.client.get("/api/tmdb/account")
        self.assertEqual(mock_get.call_count, 2)

    def test_entries_are_kept_for_the_stale_window_and_fresh_for_their_tier(self, mock_get):
        self._ok(mock_get)
        paths = ("trending/movie/week", "genre/movie/list", "movie/550")
        with patch.object(caches["tmdb"], "set", wraps=caches["tmdb"].set) as cache_set:
            for path in paths:
                self.client.get(f"/api/tmdb/{path}")
        keep = tmdb_proxy_views.STALE_KEEP_SECONDS
        self.assertEqual([c.args[2] for c in cache_set.call_args_list],
                         [tmdb_proxy_views.LIST_KEEP_SECONDS, keep, keep])
        now = time.time()
        # Past the list lifetime only the list is refetched; past the detail
        # lifetime the genre list (24 h) is still fresh.
        for later, refetched in ((tmdb_proxy_views.LIST_TTL + 1, ["trending/movie/week"]),
                                 (tmdb_proxy_views.DETAIL_TTL + 1, ["trending/movie/week", "movie/550"])):
            mock_get.reset_mock()
            with patch.object(tmdb_proxy_views, "_now", return_value=now + later):
                for path in paths:
                    self.client.get(f"/api/tmdb/{path}")
            fetched = [c.args[0].split("/3/", 1)[1] for c in mock_get.call_args_list]
            self.assertEqual(fetched, refetched, later)

    def test_cache_hits_still_count_against_the_throttle(self, mock_get):
        self._ok(mock_get)
        with patch.object(tmdb_proxy_views.TmdbProxyThrottle, "rate", "2/min", create=True):
            codes = [self.client.get("/api/tmdb/movie/550").status_code for _ in range(3)]
        self.assertEqual(codes, [200, 200, 429])
        self.assertEqual(mock_get.call_count, 1)

    def test_cache_backend_errors_fall_through_to_tmdb(self, mock_get):
        self._ok(mock_get)
        with patch.object(caches["tmdb"], "get", side_effect=DatabaseError("no table")), \
                patch.object(caches["tmdb"], "set", side_effect=DatabaseError("no table")):
            res = self.client.get("/api/tmdb/movie/550")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(mock_get.call_count, 1)


class TmdbProxyCacheTtlTests(SimpleTestCase):
    def test_lifetime_tiers(self):
        ttl = tmdb_proxy_views.cache_ttl
        for path in ("trending/all/day", "discover/tv", "search/movie", "movie/popular", "movie/now_playing",
                     "movie/upcoming", "movie/top_rated", "tv/airing_today", "tv/on_the_air", "person/popular"):
            self.assertEqual(ttl(path), tmdb_proxy_views.LIST_TTL, path)
        for path in ("genre/movie/list", "genre/tv/list", "configuration", "configuration/languages",
                     "watch/providers/regions", "watch/providers/movie"):
            self.assertEqual(ttl(path), tmdb_proxy_views.STATIC_TTL, path)
        for path in ("movie/550", "movie/550/similar", "tv/1399/season/1", "person/287", "movie/popularity"):
            self.assertEqual(ttl(path), tmdb_proxy_views.DETAIL_TTL, path)
        self.assertLessEqual(tmdb_proxy_views.LIST_TTL, 10 * 60)
        self.assertLessEqual(tmdb_proxy_views.STATIC_TTL, 24 * 60 * 60)
        self.assertLessEqual(tmdb_proxy_views.DETAIL_TTL, 6 * 60 * 60)


class TmdbProxyCacheIsolationTests(SimpleTestCase):
    def test_filling_the_proxy_cache_never_evicts_default_entries(self):
        caches["default"].set("throttle_user_1", [1, 2, 3], 300)
        self.addCleanup(caches["default"].delete, "throttle_user_1")
        limit = settings.CACHES["tmdb"]["OPTIONS"]["MAX_ENTRIES"]
        for i in range(limit + 50):
            caches["tmdb"].set(f"tmdbproxy2:{i}", {"i": i}, 60)
        caches["tmdb"].clear()
        self.assertEqual(caches["default"].get("throttle_user_1"), [1, 2, 3])

    def test_production_uses_its_own_bounded_table(self):
        prod = settings.TMDB_CACHE_PRODUCTION
        self.assertEqual(prod["BACKEND"], "django.core.cache.backends.db.DatabaseCache")
        self.assertNotEqual(prod["LOCATION"], settings.PRODUCTION_CACHE["LOCATION"])
        self.assertTrue(prod["OPTIONS"]["MAX_ENTRIES"])
        self.assertNotEqual(settings.TMDB_CACHE_DEV["LOCATION"], settings.CACHES["default"].get("LOCATION", ""))


@patch("userdata.tmdb_proxy_views._session.get")
class TmdbProxySweepB2Tests(APITestCase):
    """fix-tmdb-sweep-b2: plain paths only, translated upstream errors, order-free keys."""

    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        caches["tmdb"].clear()

    def _answer(self, mock_get, status_code=200, body=None, headers=None):
        mock_get.return_value = Mock(
            status_code=status_code, headers=headers or {}, **{"json.return_value": body or {"id": 550}}
        )

    def test_paths_that_arent_plain_are_refused_before_tmdb(self, mock_get):
        self._answer(mock_get)
        for path in ("movie/550%3Fsession_id=abc", "..%2F4%2Flist%2F1", "movie/550%23x",
                     "movie/./550", "movie//550", "movie/550%25"):
            res = self.client.get(f"/api/tmdb/{path}")
            self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST, path)
        mock_get.assert_not_called()

    def test_nested_plain_paths_are_forwarded(self, mock_get):
        self._answer(mock_get)
        for path in ("tv/1396/season/1", "watch/providers/regions", "person/287/combined_credits"):
            self.assertEqual(self.client.get(f"/api/tmdb/{path}").status_code, 200, path)

    def test_refused_server_key_is_a_502_never_a_401(self, mock_get):
        for code in (401, 403):
            self._answer(mock_get, code, {"status_code": 7})
            with self.assertLogs("userdata.tmdb_proxy_views", level="WARNING"):
                res = self.client.get("/api/tmdb/movie/550")
            self.assertEqual(res.status_code, status.HTTP_502_BAD_GATEWAY, code)
            self.assertEqual(res.json(), {"error": "TMDB request failed."})
        self.assertIsNone(caches["tmdb"].get(tmdb_proxy_views._cache_key("movie/550", [])))

    def test_rate_limit_keeps_retry_after(self, mock_get):
        self._answer(mock_get, 429, {"status_code": 25}, {"Retry-After": "7"})
        res = self.client.get("/api/tmdb/movie/550")
        self.assertEqual(res.status_code, 429)
        self.assertEqual(res["Retry-After"], "7")

    def test_same_params_in_another_order_hit_the_cache(self, mock_get):
        self._answer(mock_get)
        self.client.get("/api/tmdb/discover/movie?page=1&language=en-US")
        res = self.client.get("/api/tmdb/discover/movie?language=en-US&page=1")
        self.assertEqual(mock_get.call_count, 1)
        self.assertEqual(res["X-Cache"], "HIT")


class TmdbProxyPoolTests(SimpleTestCase):
    def test_a_call_still_queued_at_its_deadline_never_started(self):
        release = threading.Event()
        self.addCleanup(release.set)
        blockers = [tmdb_proxy_views.PROXY_POOL.submit(release.wait, 10)
                    for _ in range(tmdb_proxy_views.PROXY_POOL_SIZE)]
        try:
            with self.assertRaises(tmdb_client.TMDBDeadlineExceeded) as queued:
                tmdb_client.call_with_deadline(lambda: "never", 0.2, executor=tmdb_proxy_views.PROXY_POOL)
            self.assertTrue(queued.exception.never_started)
        finally:
            release.set()
            for b in blockers:
                b.result(timeout=5)
        with self.assertRaises(tmdb_client.TMDBDeadlineExceeded) as slow:
            tmdb_client.call_with_deadline(time.sleep, 0.1, 0.5, executor=tmdb_proxy_views.PROXY_POOL)
        self.assertFalse(slow.exception.never_started)

    def test_full_proxy_pool_doesnt_delay_other_tmdb_calls(self):
        release = threading.Event()
        self.addCleanup(release.set)
        blockers = [tmdb_proxy_views.PROXY_POOL.submit(release.wait, 10)
                    for _ in range(tmdb_proxy_views.PROXY_POOL_SIZE)]
        try:
            started = time.monotonic()
            self.assertEqual(tmdb_client.call_with_deadline(lambda: "synced", 1), "synced")
            self.assertLess(time.monotonic() - started, 0.5)
        finally:
            release.set()
            for b in blockers:
                b.result(timeout=5)


def _respond(mock_get, status_code=200, body=None, headers=None):
    """TMDB answers `status_code` with `body` (default {"id": 550})."""
    mock_get.side_effect = None
    mock_get.return_value = Mock(
        status_code=status_code, headers=headers or {}, **{"json.return_value": body or {"id": 550}}
    )


def _people(n, **extra):
    return [{"id": i, "name": f"Person {i}", "order": i, **extra} for i in range(n)]


@patch("userdata.tmdb_proxy_views._session.get")
class TmdbProxyDetailTrimTests(APITestCase):
    """Movie and TV detail answers carry only what the app shows (trim-detail-answers)."""

    def _movie(self):
        crew = [
            {"id": 1, "name": "David Fincher", "job": "Director"},
            {"id": 2, "name": "Jim Uhls", "job": "Screenplay"},
            {"id": 3, "name": "Co Director", "job": "Director"},
            *({"id": 10 + i, "name": f"Crew {i}", "job": "Grip"} for i in range(185)),
        ]
        return {
            "id": 550,
            "title": "Fight Club",
            "runtime": 139,
            "credits": {"id": 550, "cast": _people(75), "crew": crew},
            "images": {
                "backdrops": [{"file_path": f"/b{i}.jpg"} for i in range(117)],
                "posters": [{"file_path": f"/p{i}.jpg"} for i in range(165)],
                "logos": [{"file_path": f"/l{i}.png"} for i in range(79)],
            },
            "watch/providers": {"results": {"US": {"flatrate": [{"provider_id": 8}]}}},
            "reviews": {"results": [{"id": "r1"}]},
        }

    def test_movie_detail_is_trimmed(self, mock_get):
        body = self._movie()
        _respond(mock_get, body=body)
        res = self.client.get("/api/tmdb/movie/550?append_to_response=credits,images,watch/providers,reviews")
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual([c["id"] for c in data["credits"]["cast"]], list(range(15)))
        self.assertEqual([c["name"] for c in data["credits"]["crew"]], ["David Fincher", "Co Director"])
        self.assertEqual(len(data["images"]["backdrops"]), 10)
        self.assertEqual(data["images"]["backdrops"][0], {"file_path": "/b0.jpg"})
        self.assertEqual((data["images"]["posters"], data["images"]["logos"]), ([], []))
        for unchanged in ("id", "title", "runtime", "watch/providers", "reviews"):
            self.assertEqual(data[unchanged], body[unchanged])
        self.assertEqual(data["credits"]["id"], 550)
        # TMDB's own answer isn't mutated.
        self.assertEqual(len(body["credits"]["cast"]), 75)

    def test_keywords_are_capped_in_both_shapes(self, mock_get):
        # company-keyword-pages: movie keywords under "keywords", TV under "results".
        words = [{"id": i, "name": f"k{i}"} for i in range(1, 31)]
        _respond(mock_get, body={"id": 550, "title": "Fight Club", "keywords": {"id": 550, "keywords": words}})
        movie = self.client.get("/api/tmdb/movie/550?append_to_response=keywords").json()
        self.assertEqual([k["id"] for k in movie["keywords"]["keywords"]], list(range(1, 21)))
        self.assertEqual(movie["keywords"]["id"], 550)

        _respond(mock_get, body={"id": 1396, "name": "Breaking Bad", "keywords": {"results": words}})
        tv = self.client.get("/api/tmdb/tv/1396?append_to_response=keywords").json()
        self.assertEqual(len(tv["keywords"]["results"]), 20)

    def test_tv_detail_is_trimmed_and_cached_trimmed(self, mock_get):
        body = {
            "id": 1396,
            "name": "Breaking Bad",
            "created_by": [{"id": 66633, "name": "Vince Gilligan"}],
            "aggregate_credits": {"cast": _people(348), "crew": _people(91, job="Writer")},
            "images": {"backdrops": [{"file_path": "/b.jpg"}] * 30, "posters": [{"file_path": "/p.jpg"}]},
        }
        _respond(mock_get, body=body)
        url = "/api/tmdb/tv/1396?append_to_response=aggregate_credits,images"
        first = self.client.get(url)
        second = self.client.get(url)
        self.assertEqual(mock_get.call_count, 1)
        self.assertEqual((first["X-Cache"], second["X-Cache"]), ("MISS", "HIT"))
        self.assertEqual(first.json(), second.json())
        data = second.json()
        self.assertEqual(len(data["aggregate_credits"]["cast"]), 15)
        self.assertEqual(data["aggregate_credits"]["crew"], [])
        self.assertEqual(data["created_by"], body["created_by"])
        self.assertEqual(len(data["images"]["backdrops"]), 10)
        self.assertEqual(data["images"]["posters"], [])
        self.assertNotIn("logos", data["images"])  # a part's missing list stays missing

    def test_other_paths_are_untouched(self, mock_get):
        credits = {"cast": _people(40), "crew": [{"id": 1, "job": "Grip"}]}
        images = {"profiles": [{"file_path": "/x.jpg"}] * 20, "backdrops": [{"file_path": "/b.jpg"}] * 20}
        for path, body in (
            ("movie/550/credits", {"credits": credits, **credits}),
            ("person/287/images", {"images": images, **images}),
            ("tv/1396/season/1", {"id": 1, "episodes": [{"id": 1}] * 20, "credits": credits}),
            ("person/287", {"id": 287, "images": images, "credits": credits}),
        ):
            with self.subTest(path=path):
                _respond(mock_get, body=body)
                res = self.client.get(f"/api/tmdb/{path}")
                self.assertEqual((res.status_code, res.json()), (200, body))

    def test_error_answers_are_not_trimmed(self, mock_get):
        body = {"status_code": 34, "credits": {"cast": _people(40)}}
        _respond(mock_get, 404, body)
        res = self.client.get("/api/tmdb/movie/999999999")
        self.assertEqual((res.status_code, res.json()), (404, body))

    def test_malformed_parts_pass_through(self, mock_get):
        body = {
            "id": 550,
            "credits": None,
            "aggregate_credits": {"cast": "oops", "crew": None},
            "images": ["not", "a", "dict"],
        }
        _respond(mock_get, body=body)
        res = self.client.get("/api/tmdb/movie/550?append_to_response=credits,images")
        self.assertEqual((res.status_code, res.json()), (200, body))
        crew_only_bad = {"id": 550, "credits": {"cast": _people(20), "crew": [None, "x", {"job": "Director", "id": 1}]}}
        _respond(mock_get, body=crew_only_bad)
        res = self.client.get("/api/tmdb/movie/551?append_to_response=credits")
        self.assertEqual(len(res.json()["credits"]["cast"]), 15)
        self.assertEqual(res.json()["credits"]["crew"], [{"job": "Director", "id": 1}])


def _save(path, body, age, params=()):
    """Store `body` for `path` as fetched `age` seconds ago."""
    with patch.object(tmdb_proxy_views, "_now", return_value=time.time() - age):
        tmdb_proxy_views._cache_set(tmdb_proxy_views._cache_key(path, list(params)), body, path)


@patch("userdata.tmdb_proxy_views._session.get")
class TmdbProxyStaleFallbackTests(APITestCase):
    """A failed refetch answers the last good copy (tmdb-outage-fallback)."""

    SAVED: ClassVar[dict] = {"id": 550, "title": "Saved copy"}

    def test_failed_refetch_answers_the_saved_copy(self, mock_get):
        failures = {
            "connection": lambda: setattr(mock_get, "side_effect", requests.ConnectionError("down")),
            "timeout": lambda: setattr(mock_get, "side_effect", requests.ReadTimeout("slow")),
            "500": lambda: _respond(mock_get, 500, {"status_code": 11}),
            "503 html": lambda: (_respond(mock_get, 503),
                                 setattr(mock_get.return_value.json, "side_effect", ValueError("html"))),
            "429": lambda: _respond(mock_get, 429, {"status_code": 25}, {"Retry-After": "7"}),
            "401": lambda: _respond(mock_get, 401, {"status_code": 7}),
            "403": lambda: _respond(mock_get, 403, {"status_code": 7}),
        }
        for name, fail in failures.items():
            with self.subTest(name):
                tmdb_proxy_views.BREAKER.reset()
                _save("movie/550", self.SAVED, age=20 * 60 * 60)
                fail()
                res = self.client.get("/api/tmdb/movie/550")
                self.assertEqual((res.status_code, res.json(), res["X-Cache"]), (200, self.SAVED, "STALE"))
                self.assertEqual(mock_get.call_count, 1)
                mock_get.reset_mock()

    def test_not_found_passes_through_despite_a_saved_copy(self, mock_get):
        _save("movie/550", self.SAVED, age=7 * 60 * 60)
        _respond(mock_get, 404, {"status_code": 34})
        res = self.client.get("/api/tmdb/movie/550")
        self.assertEqual((res.status_code, res.json()), (404, {"status_code": 34}))
        # The saved copy is kept for a later outage.
        saved = tmdb_proxy_views._cache_get(tmdb_proxy_views._cache_key("movie/550", []), "movie/550")
        self.assertEqual(json.loads(saved[0]), self.SAVED)

    def test_without_a_copy_failures_answer_as_before(self, mock_get):
        mock_get.side_effect = requests.ConnectionError("down")
        self.assertEqual(self.client.get("/api/tmdb/movie/550").status_code, 502)
        _respond(mock_get, 500, {"status_code": 11})
        self.assertEqual(self.client.get("/api/tmdb/movie/550").status_code, 500)

    def test_a_copy_older_than_the_stale_window_is_never_served(self, mock_get):
        _save("movie/550", self.SAVED, age=tmdb_proxy_views.STALE_KEEP_SECONDS + 60)
        mock_get.side_effect = requests.ConnectionError("down")
        self.assertEqual(self.client.get("/api/tmdb/movie/550").status_code, 502)

    def test_successful_refetch_replaces_the_copy(self, mock_get):
        _save("movie/550", self.SAVED, age=7 * 60 * 60)
        _respond(mock_get, 200, {"id": 550, "title": "New"})
        res = self.client.get("/api/tmdb/movie/550")
        self.assertEqual((res.json()["title"], res["X-Cache"]), ("New", "MISS"))
        res = self.client.get("/api/tmdb/movie/550")
        self.assertEqual((res.json()["title"], res["X-Cache"]), ("New", "HIT"))

    def test_fresh_copy_is_a_hit_without_tmdb(self, mock_get):
        _save("movie/550", self.SAVED, age=60)
        res = self.client.get("/api/tmdb/movie/550")
        self.assertEqual((res.json(), res["X-Cache"]), (self.SAVED, "HIT"))
        mock_get.assert_not_called()

    def test_unreadable_entry_is_a_miss_and_is_replaced(self, mock_get):
        key = tmdb_proxy_views._cache_key("movie/550", [])
        self.assertTrue(key.startswith("tmdbproxy2:"))
        for bad in ({"id": 550}, (time.time(), b"not zlib"), "junk", (None, None)):
            with self.subTest(bad=bad):
                caches["tmdb"].set(key, bad, 60)
                _respond(mock_get, 200, {"id": 550, "title": "Fetched"})
                res = self.client.get("/api/tmdb/movie/550")
                self.assertEqual((res.json()["title"], res["X-Cache"]), ("Fetched", "MISS"))
                self.assertEqual(json.loads(tmdb_proxy_views._cache_get(key, "movie/550")[0])["title"], "Fetched")

    def test_stored_bodies_are_compressed(self, mock_get):
        _respond(mock_get, 200, {"id": 550, "overview": "x" * 10_000})
        self.client.get("/api/tmdb/movie/550")
        _fetched_at, blob = caches["tmdb"].get(tmdb_proxy_views._cache_key("movie/550", []))
        self.assertIsInstance(blob, bytes)
        self.assertLess(len(blob), 1000)

    def test_lists_keep_a_fallback_copy_for_a_day_and_search_none(self, mock_get):
        mock_get.side_effect = requests.ConnectionError("down")
        _save("trending/movie/week", {"results": []}, age=20 * 60 * 60)
        self.assertEqual(self.client.get("/api/tmdb/trending/movie/week")["X-Cache"], "STALE")
        _save("discover/movie", {"results": []}, age=tmdb_proxy_views.LIST_KEEP_SECONDS + 60)
        self.assertEqual(self.client.get("/api/tmdb/discover/movie").status_code, 502)
        _save("search/movie", {"results": []}, age=tmdb_proxy_views.LIST_TTL + 60, params=[("query", "x")])
        self.assertEqual(self.client.get("/api/tmdb/search/movie?query=x").status_code, 502)
        self.assertEqual(
            [tmdb_proxy_views.keep_seconds(p) for p in ("search/tv", "discover/tv", "genre/tv/list", "tv/1")],
            [tmdb_proxy_views.LIST_TTL, tmdb_proxy_views.LIST_KEEP_SECONDS,
             tmdb_proxy_views.STALE_KEEP_SECONDS, tmdb_proxy_views.STALE_KEEP_SECONDS],
        )

    def test_a_request_that_cant_be_built_is_a_502(self, mock_get):
        mock_get.side_effect = ValueError("bad param")
        with self.assertLogs("userdata.tmdb_proxy_views", level="ERROR"):
            res = self.client.get("/api/tmdb/movie/550")
        self.assertEqual((res.status_code, res.json()), (502, {"error": "TMDB request failed."}))

    def test_x_cache_is_exposed_cross_origin(self, mock_get):
        self.assertIn("x-cache", [h.lower() for h in settings.CORS_EXPOSE_HEADERS])


class _Clock:
    def __init__(self):
        self.now = 1000.0

    def __call__(self):
        return self.now


@patch("userdata.tmdb_proxy_views._session.get")
class TmdbProxyBreakerTests(APITestCase):
    """Repeated TMDB failures pause calls to TMDB (tmdb-outage-fallback)."""

    def setUp(self):
        self.clock = _Clock()
        patcher = patch.object(tmdb_proxy_views.BREAKER, "_clock", self.clock)
        patcher.start()
        self.addCleanup(patcher.stop)

    def _down(self, mock_get, n=tmdb_proxy_views.BREAKER_THRESHOLD):
        mock_get.side_effect = requests.ConnectionError("down")
        with self.assertLogs("userdata.tmdb_proxy_views", level="ERROR"):
            for i in range(n):
                self.client.get(f"/api/tmdb/movie/{9000 + i}")
        mock_get.reset_mock()

    def test_consecutive_failures_pause_calls(self, mock_get):
        self._down(mock_get)
        _save("movie/550", {"id": 550}, age=7 * 60 * 60)
        res = self.client.get("/api/tmdb/movie/550")
        self.assertEqual((res.status_code, res["X-Cache"]), (200, "STALE"))
        res = self.client.get("/api/tmdb/movie/551")
        self.assertEqual(res.status_code, 503)
        self.assertEqual(res.json()["code"], "tmdb_unavailable")
        self.assertEqual(res["Retry-After"], str(tmdb_proxy_views.BREAKER_PAUSE_SECONDS))
        self.clock.now += 12.5
        self.assertEqual(self.client.get("/api/tmdb/movie/551")["Retry-After"], "18")
        mock_get.assert_not_called()

    def test_fewer_failures_dont_pause(self, mock_get):
        self._down(mock_get, tmdb_proxy_views.BREAKER_THRESHOLD - 1)
        _respond(mock_get)
        self.assertEqual(self.client.get("/api/tmdb/movie/551").status_code, 200)
        self._down(mock_get, tmdb_proxy_views.BREAKER_THRESHOLD - 1)
        self.assertEqual(self.client.get("/api/tmdb/movie/552").status_code, 502)  # count restarted after the 200

    def test_probe_success_resumes_calls(self, mock_get):
        self._down(mock_get)
        self.clock.now += tmdb_proxy_views.BREAKER_PAUSE_SECONDS + 1
        _respond(mock_get)
        self.assertEqual(self.client.get("/api/tmdb/movie/551").status_code, 200)
        self.assertEqual(self.client.get("/api/tmdb/movie/552").status_code, 200)
        self.assertEqual(mock_get.call_count, 2)

    def test_probe_failure_pauses_again(self, mock_get):
        self._down(mock_get)
        self.clock.now += tmdb_proxy_views.BREAKER_PAUSE_SECONDS + 1
        mock_get.side_effect = requests.ReadTimeout("still down")
        with self.assertLogs("userdata.tmdb_proxy_views", level="ERROR"):
            self.assertEqual(self.client.get("/api/tmdb/movie/551").status_code, 502)
        self.assertEqual(mock_get.call_count, 1)
        res = self.client.get("/api/tmdb/movie/552")
        self.assertEqual((res.status_code, res["Retry-After"]), (503, str(tmdb_proxy_views.BREAKER_PAUSE_SECONDS)))
        self.assertEqual(mock_get.call_count, 1)

    def test_only_one_probe_goes_out(self, _mock_get):
        breaker = tmdb_proxy_views._Breaker(clock=self.clock)
        for i in range(tmdb_proxy_views.BREAKER_THRESHOLD):
            breaker.record(tmdb_proxy_views.OUTAGE, False, f"movie/{i}")
        self.clock.now += tmdb_proxy_views.BREAKER_PAUSE_SECONDS + 1
        self.assertEqual(breaker.allow(), (None, True))
        wait, is_probe = breaker.allow()
        self.assertIsNotNone(wait)
        self.assertFalse(is_probe)
        breaker.record(tmdb_proxy_views.ANSWERED, True)
        self.assertEqual(breaker.allow(), (None, False))

    def test_one_failing_path_doesnt_pause_tmdb(self, mock_get):
        mock_get.side_effect = requests.ConnectionError("one title")
        with self.assertLogs("userdata.tmdb_proxy_views", level="ERROR"):
            for _ in range(tmdb_proxy_views.BREAKER_THRESHOLD * 2):
                self.assertEqual(self.client.get("/api/tmdb/tv/1396/season/9").status_code, 502)
            # Failures on a second path still fall short of the path minimum.
            for _ in range(3):
                self.client.get("/api/tmdb/tv/1396/season/8")
        _respond(mock_get)
        self.assertEqual(self.client.get("/api/tmdb/movie/551").status_code, 200)

    def test_own_errors_dont_count(self, mock_get):
        queued = tmdb_client.TMDBDeadlineExceeded("queued")
        queued.never_started = True
        with self.assertLogs("userdata.tmdb_proxy_views", level="ERROR"):
            for i, error in enumerate([queued, ValueError("bad param")] * tmdb_proxy_views.BREAKER_THRESHOLD):
                mock_get.side_effect = error
                self.assertEqual(self.client.get(f"/api/tmdb/movie/{100 + i}").status_code, 502)
        _respond(mock_get)
        self.assertEqual(self.client.get("/api/tmdb/movie/551").status_code, 200)

    def test_not_found_answers_dont_trip_it(self, mock_get):
        _respond(mock_get, 404)
        for i in range(tmdb_proxy_views.BREAKER_THRESHOLD * 2):
            self.assertEqual(self.client.get(f"/api/tmdb/movie/{i + 1}").status_code, 404)
        self.assertEqual(self.client.get("/api/tmdb/movie/999").status_code, 404)

    def test_neutral_answers_and_hits_dont_reset_the_count(self, mock_get):
        self._down(mock_get, tmdb_proxy_views.BREAKER_THRESHOLD - 1)
        _save("movie/550", {"id": 550}, age=60)
        self.assertEqual(self.client.get("/api/tmdb/movie/550")["X-Cache"], "HIT")
        for code in (404, 429):
            _respond(mock_get, code)
            self.client.get(f"/api/tmdb/movie/{code}")
        self.assertEqual(self.client.get("/api/tmdb/movie/abc..").status_code, 400)
        self._down(mock_get, 1)
        self.assertEqual(self.client.get("/api/tmdb/movie/551").status_code, 503)
