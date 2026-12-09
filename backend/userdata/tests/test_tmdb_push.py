"""tmdb-rating-push: the app's stored ratings, sent to the connected TMDB
account two titles per request, under the rating lock and the call deadline."""
import re
from contextlib import contextmanager
from pathlib import Path
from unittest.mock import patch

import requests
from django.contrib.auth.models import User
from django.core.cache import cache
from rest_framework import status
from rest_framework.test import APITestCase

from userdata import tmdb_client, tmdb_views
from userdata.models import RatingEntry, TMDBProfile

URL = "/api/tmdb-auth/push-ratings/"
POST = "userdata.tmdb_client.post_rating"


def _tmdb_error(status_code, body):
    response = requests.Response()
    response.status_code = status_code
    response._content = body.encode()
    return requests.HTTPError(response=response)


SESSION_DENIED = _tmdb_error(401, '{"status_code": 3, "status_message": "denied"}')
KEY_INVALID = _tmdb_error(401, '{"status_code": 7, "status_message": "Invalid API key"}')


def _items(*pairs):
    return {"items": [{"mediaId": i, "mediaType": t} for i, t in pairs]}


class TmdbPushTests(APITestCase):
    def setUp(self):
        cache.clear()  # throttle counters
        self.addCleanup(cache.clear)
        self.user = User.objects.create_user(username="push", password="Xk9#mQ2vTz8p")
        self.client.force_authenticate(user=self.user)
        RatingEntry.objects.create(user=self.user, media_id=550, media_type="movie", title="FC", user_rating=8)
        RatingEntry.objects.create(user=self.user, media_id=1396, media_type="tv", title="BB", user_rating=9.5)

    def _connect(self, **fields):
        return TMDBProfile.objects.create(user=self.user, session_id="sess-a", **fields)

    def _post(self, body):
        return self.client.post(URL, body, format="json")

    def test_sends_the_stored_score_not_one_from_the_request(self):
        self._connect()
        with patch(POST) as post:
            res = self._post({"items": [
                {"mediaId": 550, "mediaType": "movie", "value": 2},
                {"mediaId": 1396, "mediaType": "tv", "userRating": 1},
            ]})
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data, {"sent": 2, "skipped": 0, "failed": 0})
        self.assertEqual(
            sorted(c.args for c in post.call_args_list),
            sorted([("movie", 550, "sess-a", 8), ("tv", 1396, "sess-a", 9.5)]),
        )

    def test_title_held_by_another_write_fails_without_waiting(self):
        self._connect()

        @contextmanager
        def held_for_550(user_id, media_type, media_id, *, wait=True):
            yield media_id != 550

        with patch("userdata.tmdb_views._rating_lock", held_for_550), patch(POST) as post:
            res = self._post(_items((550, "movie"), (1396, "tv")))
        self.assertEqual(res.data, {"sent": 1, "skipped": 0, "failed": 1})
        self.assertEqual([c.args[:2] for c in post.call_args_list], [("tv", 1396)])

    def test_unrated_title_is_skipped(self):
        self._connect()
        with patch(POST) as post:
            res = self._post(_items((551, "movie")))
        self.assertEqual(res.data, {"sent": 0, "skipped": 1, "failed": 0})
        post.assert_not_called()

    def test_another_users_rating_is_never_sent(self):
        other = User.objects.create_user(username="other", password="Xk9#mQ2vTz8p")
        RatingEntry.objects.create(user=other, media_id=999, media_type="movie", title="X", user_rating=3)
        self._connect()
        with patch(POST) as post:
            res = self._post(_items((999, "movie")))
        self.assertEqual(res.data["skipped"], 1)
        post.assert_not_called()

    def test_409_without_a_usable_connection(self):
        with patch(POST) as post:
            self.assertEqual(self._post(_items((550, "movie"))).status_code, status.HTTP_409_CONFLICT)
            self._connect(needs_reconnect=True)
            self.assertEqual(self._post(_items((550, "movie"))).status_code, status.HTTP_409_CONFLICT)
        post.assert_not_called()

    def test_refused_session_marks_reconnect_and_stops(self):
        profile = self._connect()
        with patch(POST, side_effect=SESSION_DENIED) as post:
            res = self._post(_items((550, "movie"), (1396, "tv")))
        self.assertEqual(res.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(post.call_count, 1)  # the second title isn't sent
        profile.refresh_from_db()
        self.assertTrue(profile.needs_reconnect)

    def test_refused_server_key_marks_nobody(self):
        profile = self._connect()
        with patch(POST, side_effect=KEY_INVALID):
            res = self._post(_items((550, "movie")))
        self.assertEqual(res.data, {"sent": 0, "skipped": 0, "failed": 1})
        profile.refresh_from_db()
        self.assertFalse(profile.needs_reconnect)

    def test_a_failure_counts_and_the_rest_still_go(self):
        self._connect()
        with patch(POST, side_effect=[requests.Timeout(), None]) as post:
            res = self._post(_items((550, "movie"), (1396, "tv")))
        self.assertEqual(res.data, {"sent": 1, "skipped": 0, "failed": 1})
        self.assertEqual(post.call_count, 2)

    def test_bad_requests(self):
        self._connect()
        with patch(POST) as post:
            for body in (
                {"items": []},
                _items((1, "movie"), (2, "movie"), (3, "movie")),
                _items((0, "movie")),
                _items((1, "game")),
                {"items": "nope"},
                [{"mediaId": 1, "mediaType": "movie"}],
            ):
                self.assertEqual(self._post(body).status_code, status.HTTP_400_BAD_REQUEST, body)
        post.assert_not_called()

    def test_each_title_runs_under_its_rating_lock(self):
        self._connect()
        taken = []

        @contextmanager
        def recording_lock(user_id, media_type, media_id, *, wait=True):
            self.assertFalse(wait, "the push must not wait on the rating lock")
            taken.append((user_id, media_type, media_id))
            yield True

        with patch("userdata.tmdb_views._rating_lock", recording_lock), patch(POST):
            self._post(_items((550, "movie"), (1396, "tv")))
        self.assertEqual(taken, [(self.user.id, "movie", 550), (self.user.id, "tv", 1396)])

    def test_every_tmdb_call_runs_under_the_deadline(self):
        self._connect()
        with patch("userdata.tmdb_client.call_with_deadline") as bounded:
            self._post(_items((550, "movie"), (1396, "tv")))
        self.assertEqual(bounded.call_count, tmdb_views.PUSH_TMDB_CALLS)
        for call in bounded.call_args_list:
            self.assertEqual(call.args[1], tmdb_client.TMDB_CALL_DEADLINE)

    def test_budget_fits_under_gunicorn_timeout(self):
        entrypoint = (Path(__file__).resolve().parents[2] / "docker-entrypoint.sh").read_text()
        match = re.search(r"gunicorn .*--timeout (\d+)", entrypoint)
        self.assertIsNotNone(match, "docker-entrypoint.sh must set gunicorn --timeout explicitly")
        self.assertEqual(tmdb_views.PUSH_TMDB_CALLS, tmdb_views.PUSH_BATCH)
        self.assertEqual(tmdb_views.PUSH_BUDGET_SECONDS, tmdb_views.PUSH_TMDB_CALLS * tmdb_client.TMDB_CALL_DEADLINE)
        self.assertLessEqual(tmdb_views.PUSH_BUDGET_SECONDS, int(match.group(1)) - 10)
