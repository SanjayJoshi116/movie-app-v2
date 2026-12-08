"""tmdb-library-import: one page of the connected TMDB account's ratings or
watchlist per request, cleaned into the bulk endpoints' field names."""
import re
from pathlib import Path
from unittest.mock import patch

import requests
from django.contrib.auth.models import User
from django.core.cache import cache
from rest_framework import status
from rest_framework.test import APITestCase

from userdata import tmdb_client, tmdb_views
from userdata.models import TMDBProfile

URL = "/api/tmdb-auth/library/"
ACCOUNT = "userdata.tmdb_client.get_account"
LIST = "userdata.tmdb_client.get_account_list"


def _tmdb_error(status_code, body):
    response = requests.Response()
    response.status_code = status_code
    response._content = body.encode()
    return requests.HTTPError(response=response)


SESSION_DENIED = _tmdb_error(401, '{"status_code": 3, "status_message": "denied"}')
KEY_INVALID = _tmdb_error(401, '{"status_code": 7, "status_message": "Invalid API key"}')


def _page(results, total_pages=1, page=1):
    return {"page": page, "results": results, "total_pages": total_pages, "total_results": len(results)}


MOVIE = {"id": 550, "title": "Fight Club", "poster_path": "/fc.jpg", "vote_average": 8.4, "rating": 9}
SHOW = {"id": 1396, "name": "Breaking Bad", "poster_path": "/bb.jpg", "vote_average": 8.9, "rating": 9.5}


class TmdbLibraryTestCase(APITestCase):
    def setUp(self):
        cache.clear()  # throttle counters
        self.addCleanup(cache.clear)
        self.user = User.objects.create_user(username="lib", password="Xk9#mQ2vTz8p")
        self.client.force_authenticate(user=self.user)

    def _connect(self, session_id="sess-a", account_id=77, **fields):
        return TMDBProfile.objects.create(
            user=self.user, session_id=session_id, tmdb_account_id=account_id, **fields
        )

    def _get(self, kind="rated_movies", page=None):
        params = {"kind": kind}
        if page is not None:
            params["page"] = page
        return self.client.get(URL, params)


class PageShapeTests(TmdbLibraryTestCase):
    def test_each_kind(self):
        self._connect()
        cases = (
            ("rated_movies", MOVIE, {"mediaId": 550, "mediaType": "movie", "title": "Fight Club",
                                     "posterPath": "/fc.jpg", "voteAverage": 8.4, "userRating": 9}),
            ("rated_tv", SHOW, {"mediaId": 1396, "mediaType": "tv", "title": "Breaking Bad",
                                "posterPath": "/bb.jpg", "voteAverage": 8.9, "userRating": 9.5}),
            ("watchlist_movies", MOVIE, {"mediaId": 550, "mediaType": "movie", "title": "Fight Club",
                                         "posterPath": "/fc.jpg", "voteAverage": 8.4}),
            ("watchlist_tv", SHOW, {"mediaId": 1396, "mediaType": "tv", "title": "Breaking Bad",
                                    "posterPath": "/bb.jpg", "voteAverage": 8.9}),
        )
        for kind, record, expected in cases:
            with self.subTest(kind=kind), patch(LIST, return_value=_page([record], total_pages=3)) as fetch:
                res = self._get(kind, page=2)
                self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
                self.assertEqual(res.data, {"page": 2, "totalPages": 3, "items": [expected]})
                fetch.assert_called_once_with(77, kind, "sess-a", 2)

    def test_page_defaults_to_one(self):
        self._connect()
        with patch(LIST, return_value=_page([])) as fetch:
            res = self._get()
        self.assertEqual(res.data, {"page": 1, "totalPages": 1, "items": []})
        self.assertEqual(fetch.call_args.args[3], 1)

    def test_bad_kind_or_page_is_400_without_a_tmdb_call(self):
        self._connect()
        with patch(LIST) as fetch:
            for params in ({"kind": "favorites"}, {}, {"kind": "rated_tv", "page": 0},
                           {"kind": "rated_tv", "page": "x"}, {"kind": "rated_tv", "page": 1.5},
                           {"kind": "rated_tv", "page": 100000}):
                with self.subTest(params=params):
                    self.assertEqual(self.client.get(URL, params).status_code, status.HTTP_400_BAD_REQUEST)
        fetch.assert_not_called()

    def test_signed_out_is_refused(self):
        self.client.force_authenticate(user=None)
        self.assertEqual(self._get().status_code, status.HTTP_401_UNAUTHORIZED)

    def test_session_never_in_the_response(self):
        self._connect(session_id="sess-secret")
        with patch(LIST, return_value=_page([MOVIE])):
            res = self._get()
        self.assertNotIn("sess-secret", res.content.decode())


class CleaningTests(TmdbLibraryTestCase):
    def _items(self, kind, results):
        with patch(LIST, return_value=_page(results)):
            res = self._get(kind)
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        return res.data["items"]

    def test_odd_ratings_are_left_out(self):
        self._connect()
        bad = [0, 0.25, 7.3, 10.5, -1, None, "8", True, float("nan"), float("inf")]
        results = [{**MOVIE, "id": 100 + i, "rating": r} for i, r in enumerate(bad)]
        results.append({**MOVIE, "id": 1, "rating": 0.5})
        results.append({**MOVIE, "id": 2, "rating": 10})
        results.append({"id": 3, "title": "No rating key"})
        items = self._items("rated_movies", results)
        self.assertEqual([i["mediaId"] for i in items], [1, 2])

    def test_bad_ids_and_entries_are_left_out(self):
        self._connect()
        results = [MOVIE, {"id": 0, "title": "zero"}, {"id": -4, "title": "negative"}, {"id": "7", "title": "text"},
                   {"id": 2**31, "title": "too big"}, {"id": True, "title": "flag"}, "junk", None, {"title": "no id"}]
        items = self._items("watchlist_movies", results)
        self.assertEqual([i["mediaId"] for i in items], [550])

    def test_missing_score_poster_and_title(self):
        self._connect()
        results = [{"id": 9}, {"id": 10, "title": 12, "poster_path": 5, "vote_average": "8"},
                   {"id": 11, "title": "  Padded  ", "poster_path": "", "vote_average": 11},
                   {"id": 12, "title": "x" * 600, "poster_path": "/" + "p" * 600, "vote_average": float("nan")}]
        items = self._items("watchlist_movies", results)
        self.assertEqual(items[0], {"mediaId": 9, "mediaType": "movie", "title": "", "posterPath": None,
                                    "voteAverage": None})
        self.assertEqual((items[1]["title"], items[1]["posterPath"], items[1]["voteAverage"]), ("", None, None))
        self.assertEqual((items[2]["title"], items[2]["posterPath"], items[2]["voteAverage"]), ("Padded", None, None))
        self.assertEqual((len(items[3]["title"]), items[3]["posterPath"], items[3]["voteAverage"]), (500, None, None))

    def test_tv_title_comes_from_name(self):
        self._connect()
        items = self._items("watchlist_tv", [{"id": 5, "name": "A Show", "title": "wrong field"}])
        self.assertEqual(items[0]["title"], "A Show")

    def test_malformed_list_is_a_failure_not_an_empty_page(self):
        self._connect()
        for body in ({"results": None}, {}, {"results": {"0": MOVIE}}):
            with self.subTest(body=body), patch(LIST, return_value=body):
                res = self._get()
                self.assertEqual(res.status_code, status.HTTP_502_BAD_GATEWAY)
                self.assertEqual(res.data, {"error": tmdb_views.TMDB_UNREACHABLE})

    def test_bad_total_pages_falls_back_to_the_page_asked(self):
        self._connect()
        for total in (None, 0, "3", True):
            with self.subTest(total=total), patch(LIST, return_value={"results": [], "total_pages": total}):
                self.assertEqual(self._get(page=4).data["totalPages"], 4)


class ConnectionStateTests(TmdbLibraryTestCase):
    def test_not_connected_makes_no_tmdb_call(self):
        with patch(ACCOUNT) as account, patch(LIST) as fetch:
            res = self._get()
            TMDBProfile.objects.create(user=self.user, session_id="")
            res_blank = self._get()
        for r in (res, res_blank):
            self.assertEqual(r.status_code, status.HTTP_409_CONFLICT)
            self.assertEqual(r.data, {"error": tmdb_views.TMDB_CONNECT_FIRST})
        account.assert_not_called()
        fetch.assert_not_called()

    def test_marked_connection_makes_no_tmdb_call(self):
        self._connect(needs_reconnect=True)
        with patch(ACCOUNT) as account, patch(LIST) as fetch:
            res = self._get()
        self.assertEqual(res.status_code, status.HTTP_409_CONFLICT)
        account.assert_not_called()
        fetch.assert_not_called()

    def test_session_refused_marks_and_keeps_the_session(self):
        self._connect()
        with patch(LIST, side_effect=SESSION_DENIED):
            res = self._get()
        self.assertEqual(res.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(res.data, {"error": tmdb_views.TMDB_CONNECT_FIRST})
        profile = TMDBProfile.objects.get(user=self.user)
        self.assertEqual((profile.session_id, profile.needs_reconnect), ("sess-a", True))

    def test_session_refused_on_the_account_call_marks_too(self):
        self._connect(account_id=None)
        with patch(ACCOUNT, side_effect=SESSION_DENIED), patch(LIST) as fetch:
            res = self._get()
        self.assertEqual(res.status_code, status.HTTP_409_CONFLICT)
        self.assertTrue(TMDBProfile.objects.get(user=self.user).needs_reconnect)
        fetch.assert_not_called()

    def test_other_failures_are_generic_502_and_mark_nothing(self):
        self._connect()
        failures = (KEY_INVALID, _tmdb_error(500, "oops"), _tmdb_error(401, "<html>"), requests.ConnectionError(),
                    requests.Timeout(), tmdb_client.TMDBDeadlineExceeded("slow"), ValueError("not an object"))
        for failure in failures:
            with self.subTest(failure=type(failure).__name__), patch(LIST, side_effect=failure), \
                    self.assertLogs("userdata.tmdb_views", level="WARNING") as logs:
                res = self._get()
                self.assertEqual(res.status_code, status.HTTP_502_BAD_GATEWAY)
                self.assertEqual(res.data, {"error": tmdb_views.TMDB_UNREACHABLE})
                self.assertFalse(TMDBProfile.objects.get(user=self.user).needs_reconnect)
                # The exception's type only: its text carries the URL (key and session).
                self.assertNotIn("sess-a", "\n".join(logs.output))

    def test_only_the_callers_own_session_is_used(self):
        other = User.objects.create_user(username="other", password="Xk9#mQ2vTz8p")
        TMDBProfile.objects.create(user=other, session_id="sess-other", tmdb_account_id=99)
        with patch(LIST) as fetch:
            self.assertEqual(self._get().status_code, status.HTTP_409_CONFLICT)
        fetch.assert_not_called()
        self._connect()
        with patch(LIST, return_value=_page([])) as fetch:
            self._get()
        fetch.assert_called_once_with(77, "rated_movies", "sess-a", 1)


class AccountIdTests(TmdbLibraryTestCase):
    def test_fetched_once_then_stored(self):
        self._connect(account_id=None)
        with patch(ACCOUNT, return_value={"id": 4242}) as account, patch(LIST, return_value=_page([])) as fetch:
            self._get()
            self._get(page=2)
        account.assert_called_once_with("sess-a")
        self.assertEqual([c.args[0] for c in fetch.call_args_list], [4242, 4242])
        self.assertEqual(TMDBProfile.objects.get(user=self.user).tmdb_account_id, 4242)

    def test_unusable_account_id_is_a_failure(self):
        self._connect(account_id=None)
        for body in ({}, {"id": None}, {"id": "12"}, {"id": 0}, {"id": True}):
            with self.subTest(body=body), patch(ACCOUNT, return_value=body), patch(LIST) as fetch:
                self.assertEqual(self._get().status_code, status.HTTP_502_BAD_GATEWAY)
                fetch.assert_not_called()
        self.assertIsNone(TMDBProfile.objects.get(user=self.user).tmdb_account_id)

    def test_not_stored_when_the_session_changed_meanwhile(self):
        self._connect(account_id=None)

        def reconnect_then_answer(_session_id):
            TMDBProfile.objects.filter(user=self.user).update(session_id="sess-new")
            return {"id": 4242}

        # Inline, so the side effect's write is on this test's connection.
        with patch("userdata.tmdb_client.call_with_deadline", side_effect=lambda fn, _d, *a, **k: fn(*a, **k)), \
                patch(ACCOUNT, side_effect=reconnect_then_answer), patch(LIST, return_value=_page([])):
            self._get()
        self.assertIsNone(TMDBProfile.objects.get(user=self.user).tmdb_account_id)

    def test_forgotten_when_tmdb_no_longer_knows_it(self):
        self._connect(account_id=77)
        not_found = _tmdb_error(404, '{"status_code": 34}')
        with patch(LIST, side_effect=not_found), self.assertLogs("userdata.tmdb_views", level="WARNING"):
            res = self._get()
        # Still a failed read, never an empty page; the next try asks again.
        self.assertEqual(res.status_code, status.HTTP_502_BAD_GATEWAY)
        self.assertIsNone(TMDBProfile.objects.get(user=self.user).tmdb_account_id)
        with patch(ACCOUNT, return_value={"id": 4242}) as account, patch(LIST, return_value=_page([])) as fetch:
            self.assertEqual(self._get().status_code, status.HTTP_200_OK)
        account.assert_called_once_with("sess-a")
        fetch.assert_called_once_with(4242, "rated_movies", "sess-a", 1)

    def test_other_failures_keep_it(self):
        self._connect(account_id=77)
        with patch(LIST, side_effect=_tmdb_error(500, "oops")), self.assertLogs("userdata.tmdb_views", level="WARNING"):
            self._get()
        self.assertEqual(TMDBProfile.objects.get(user=self.user).tmdb_account_id, 77)

    @patch("userdata.tmdb_client.revoke_in_background")
    def test_cleared_on_reconnect_and_disconnect(self, _revoke):
        self._connect()
        with patch("userdata.tmdb_client.get_request_token", return_value={"request_token": "tok"}):
            self.client.get("/api/tmdb-auth/request-token/")
        with patch("userdata.tmdb_client.create_session", return_value={"session_id": "sess-b"}):
            res = self.client.post("/api/tmdb-auth/create-session/", {"request_token": "tok"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIsNone(TMDBProfile.objects.get(user=self.user).tmdb_account_id)

        TMDBProfile.objects.filter(user=self.user).update(tmdb_account_id=5)
        self.client.delete("/api/tmdb-auth/disconnect/")
        self.assertIsNone(TMDBProfile.objects.get(user=self.user).tmdb_account_id)


class BudgetAndThrottleTests(TmdbLibraryTestCase):
    @patch("userdata.tmdb_views.TmdbLibraryThrottle.get_rate", return_value="2/min")
    def test_throttled_per_user_before_any_tmdb_call(self, _rate):
        self._connect()
        with patch(LIST, return_value=_page([])) as fetch:
            codes = [self._get().status_code for _ in range(3)]
            last = self._get()
        self.assertEqual(codes, [200, 200, 429])
        self.assertIn("Retry-After", last.headers)
        self.assertEqual(fetch.call_count, 2)

    def test_every_tmdb_call_runs_under_the_deadline(self):
        self._connect(account_id=None)
        with patch("userdata.tmdb_client.call_with_deadline", side_effect=[{"id": 4242}, _page([])]) as bounded:
            self.assertEqual(self._get().status_code, status.HTTP_200_OK)
        self.assertEqual(bounded.call_count, tmdb_views.LIBRARY_TMDB_CALLS)
        for call in bounded.call_args_list:
            self.assertEqual(call.args[1], tmdb_client.TMDB_CALL_DEADLINE)

    def test_budget_fits_under_gunicorn_timeout(self):
        entrypoint = (Path(__file__).resolve().parents[2] / "docker-entrypoint.sh").read_text()
        match = re.search(r"gunicorn .*--timeout (\d+)", entrypoint)
        self.assertIsNotNone(match, "docker-entrypoint.sh must set gunicorn --timeout explicitly")
        self.assertEqual(tmdb_views.LIBRARY_BUDGET_SECONDS,
                         tmdb_views.LIBRARY_TMDB_CALLS * tmdb_client.TMDB_CALL_DEADLINE)
        self.assertLessEqual(tmdb_views.LIBRARY_BUDGET_SECONDS, int(match.group(1)) - 10)
