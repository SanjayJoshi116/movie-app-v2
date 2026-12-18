import re
import threading
import time
from datetime import timedelta
from pathlib import Path
from unittest.mock import patch

import requests
from django.contrib.auth.models import User
from django.core.cache import cache
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from userdata import social_views
from userdata.models import FollowedPerson
from userdata.social_views import credits_cache
from userdata.tests.waiting import wait_for

# A release date inside "New from"'s window (the last two years or ahead).
RECENT = (timezone.now().date() - timedelta(days=30)).isoformat()


def _day(offset):
    return (timezone.now().date() + timedelta(days=offset)).isoformat()


class FollowedPeopleTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="fern", password="Xk9#mQ2vTz8p")
        self.client.force_authenticate(user=self.user)

    def _follow(self, person_id=287, name="Brad Pitt"):
        return self.client.post("/api/followed-people/", {"personId": person_id, "name": name}, format="json")

    def test_follow_then_refollow_is_idempotent(self):
        first = self._follow()
        self.assertEqual(first.status_code, status.HTTP_201_CREATED)
        self.assertEqual((first.data["personId"], first.data["name"]), (287, "Brad Pitt"))
        again = self._follow()
        self.assertEqual(again.status_code, status.HTTP_200_OK)
        self.assertEqual(FollowedPerson.objects.filter(user=self.user).count(), 1)

    def test_list_is_paginated_newest_first(self):
        self._follow(1, "First")
        self._follow(2, "Second")
        res = self.client.get("/api/followed-people/")
        self.assertEqual(res.data["count"], 2)
        self.assertEqual([p["personId"] for p in res.data["results"]], [2, 1])

    def test_unfollow_and_unfollow_missing(self):
        self._follow()
        res = self.client.delete("/api/followed-people/287/")
        self.assertEqual(res.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(FollowedPerson.objects.filter(user=self.user).exists())
        res = self.client.delete("/api/followed-people/287/")
        self.assertEqual(res.status_code, status.HTTP_204_NO_CONTENT)

    def test_unfollow_never_touches_another_users_follow(self):
        other = User.objects.create_user(username="other", password="Xk9#mQ2vTz8p")
        FollowedPerson.objects.create(user=other, person_id=287, name="Brad Pitt")
        self.client.delete("/api/followed-people/287/")
        self.assertTrue(FollowedPerson.objects.filter(user=other).exists())


class FollowedPeopleRecommendationsBudgetTests(APITestCase):
    def setUp(self):
        cache.clear()  # per-person credits are cached across requests
        self.user = User.objects.create_user(username="fenn", password="Xk9#mQ2vTz8p")
        self.client.force_authenticate(user=self.user)
        FollowedPerson.objects.bulk_create([
            FollowedPerson(user=self.user, person_id=i, name=f"P{i}") for i in range(1, 7)
        ])

    @patch("userdata.social_views.FOLLOWED_RECS_BUDGET_SECONDS", 0.5)
    @patch("userdata.tmdb_client._get")
    def test_slow_tmdb_returns_within_budget_with_what_arrived(self, mock_get):
        release = threading.Event()
        self.addCleanup(release.set)  # let abandoned worker threads finish

        def get(path, *args, **kwargs):
            person_id = int(re.fullmatch(r"/person/(\d+)/combined_credits", path).group(1))
            if person_id != 6:
                release.wait(10)  # far past the budget
            return {"cast": [{"id": 100 + person_id, "media_type": "movie", "title": f"T{person_id}",
                              "vote_average": 7, "popularity": 10, "release_date": RECENT}]}
        mock_get.side_effect = get

        started = time.monotonic()
        res = self.client.get("/api/recommendations/followed-people/")
        elapsed = time.monotonic() - started

        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertLess(elapsed, 0.5 + 2)
        # The ones that didn't arrive are named, not left out.
        self.assertEqual({s["key"] for s in res.data if s.get("unavailable")}, {f"follow-{i}" for i in range(1, 6)})
        self.assertEqual([i["title"] for s in res.data for i in s["items"]], ["T6"])
        self.assertIsNotNone(credits_cache().get(social_views._credits_key(6)))  # arrived in time: cached
        self.assertIsNone(credits_cache().get(social_views._credits_key(5)))

        # Fetches that finish later are cached by the next call, not refetched.
        release.set()
        self.assertTrue(wait_for(lambda: len(social_views._late_results) == 5))
        mock_get.reset_mock()
        sections = self.client.get("/api/recommendations/followed-people/").data
        mock_get.assert_not_called()
        self.assertEqual(len(sections), 6)

    def test_budget_fits_under_gunicorn_timeout(self):
        entrypoint = (Path(__file__).resolve().parents[2] / "docker-entrypoint.sh").read_text()
        match = re.search(r"gunicorn .*--timeout (\d+)", entrypoint)
        self.assertIsNotNone(match, "docker-entrypoint.sh must set gunicorn --timeout explicitly")
        self.assertLessEqual(social_views.FOLLOWED_RECS_BUDGET_SECONDS, int(match.group(1)) - 10)


class FollowedRecsSameIdTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(username="fizz", password="Xk9#mQ2vTz8p")
        self.client.force_authenticate(user=self.user)
        FollowedPerson.objects.create(user=self.user, person_id=1, name="P1")

    @patch("userdata.tmdb_client._get")
    def test_movie_and_show_sharing_an_id_both_stay(self, mock_get):
        mock_get.return_value = {"cast": [
            {"id": 1399, "media_type": "movie", "title": "A Film", "vote_average": 7.5, "release_date": RECENT},
            {"id": 1399, "media_type": "tv", "name": "A Show", "vote_average": 8.5, "first_air_date": RECENT},
            {"id": 1399, "media_type": "tv", "name": "A Show", "vote_average": 8.5, "first_air_date": RECENT},
        ]}
        res = self.client.get("/api/recommendations/followed-people/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        items = res.data[0]["items"]
        self.assertEqual(sorted((i["id"], i["type"]) for i in items), [(1399, "movie"), (1399, "tv")])


class FollowedPeopleBulkTests(APITestCase):
    """data-backup v3: follows restore create-only and keep their followed time."""

    def setUp(self):
        self.user = User.objects.create_user(username="fol", password="Xk9#mQ2vTz8p")
        self.client.force_authenticate(user=self.user)

    def bulk(self, entries):
        return self.client.post("/api/followed-people/bulk/", {"entries": entries}, format="json")

    def test_restore_keeps_followed_time_and_order(self):
        res = self.bulk([
            {"personId": 7, "name": "Greta Gerwig", "profilePath": "/g.jpg", "followedAt": "2024-01-02T10:00:00Z"},
            {"personId": 287, "name": "Brad Pitt", "followedAt": "2024-05-01T10:00:00Z"},
        ])
        self.assertEqual(res.data, {"added": 2, "skipped": 0, "ignored": 0, "overLimit": 0})
        listed = self.client.get("/api/followed-people/").data["results"]
        self.assertEqual([p["personId"] for p in listed], [287, 7])
        self.assertEqual(listed[1]["followedAt"].isoformat().replace("+00:00", "Z"), "2024-01-02T10:00:00Z")
        self.assertEqual(listed[1]["profilePath"], "/g.jpg")

    def test_existing_follow_is_skipped(self):
        FollowedPerson.objects.create(user=self.user, person_id=7, name="Greta Gerwig")
        res = self.bulk([{"personId": 7, "name": "Someone Else"}, {"personId": 8, "name": "New"}])
        self.assertEqual(res.data, {"added": 1, "skipped": 1, "ignored": 0, "overLimit": 0})
        self.assertEqual(FollowedPerson.objects.get(user=self.user, person_id=7).name, "Greta Gerwig")

    def test_future_followed_time_is_rejected(self):
        res = self.bulk([{"personId": 7, "name": "G", "followedAt": "2999-01-01T00:00:00Z"}])
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(FollowedPerson.objects.filter(user=self.user).exists())

    def test_list_and_follow_responses_carry_followed_at(self):
        res = self.client.post("/api/followed-people/", {"personId": 9, "name": "N"}, format="json")
        self.assertIn("followedAt", res.data)


class FollowedRecsThrottleTests(APITestCase):
    """endpoint-time-budgets: followed-people recommendations are rate limited
    per user, and a throttled call never reaches TMDB."""

    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.alice = User.objects.create_user(username="alice", password="Xk9#mQ2vTz8p")
        self.bob = User.objects.create_user(username="bob", password="Xk9#mQ2vTz8p")
        for user in (self.alice, self.bob):
            FollowedPerson.objects.create(user=user, person_id=287, name="Brad Pitt")

    def _get(self, user):
        self.client.force_authenticate(user=user)
        return self.client.get("/api/recommendations/followed-people/")

    @patch("userdata.social_views.FollowedRecsThrottle.get_rate", return_value="2/min")
    @patch("userdata.social_views._fetch_followed_people_credits", return_value=[])
    def test_over_limit_is_429_without_tmdb(self, fetch, _rate):
        self.assertEqual(self._get(self.alice).status_code, 200)
        self.assertEqual(self._get(self.alice).status_code, 200)
        self.assertEqual(fetch.call_count, 2)
        res = self._get(self.alice)
        self.assertEqual(res.status_code, 429)
        self.assertEqual(fetch.call_count, 2)  # throttled before any TMDB work
        self.assertEqual(self._get(self.bob).status_code, 200)

    def test_rate_is_configured(self):
        from django.conf import settings
        self.assertEqual(settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]["followed_recs"], "30/min")


class NewFromTests(APITestCase):
    """follow-crew-credits: "New from {name}" is new and upcoming work."""

    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(username="newfrom", password="Xk9#mQ2vTz8p")
        self.client.force_authenticate(user=self.user)
        FollowedPerson.objects.create(user=self.user, person_id=525, name="A Director")

    def _titles(self):
        res = self.client.get("/api/recommendations/followed-people/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        return [i["title"] for s in res.data for i in s["items"]]

    @patch("userdata.tmdb_client._get")
    def test_newest_first_upcoming_leads_classics_left_out(self, mock_get):
        mock_get.return_value = {
            "cast": [
                {"id": 1, "media_type": "movie", "title": "Classic", "vote_average": 9, "release_date": "1999-01-01"},
            ],
            "crew": [
                {"id": 2, "media_type": "movie", "title": "Last Year", "vote_average": 7, "release_date": _day(-300),
                 "job": "Director"},
                {"id": 3, "media_type": "movie", "title": "Next Year", "vote_average": 0, "release_date": _day(200),
                 "job": "Director"},
                {"id": 4, "media_type": "tv", "name": "This Month", "vote_average": 2, "first_air_date": _day(-10),
                 "job": "Creator"},
            ],
        }
        self.assertEqual(self._titles(), ["Next Year", "This Month", "Last Year"])

    @patch("userdata.tmdb_client._get")
    def test_no_recent_work_means_no_section(self, mock_get):
        mock_get.return_value = {"cast": [
            {"id": 1, "media_type": "movie", "title": "Classic", "vote_average": 9, "release_date": "1999-01-01"},
        ]}
        res = self.client.get("/api/recommendations/followed-people/")
        self.assertEqual(res.data, [])

    @patch("userdata.tmdb_client._get", side_effect=requests.ConnectionError)
    def test_failed_lookup_is_said_not_left_out(self, _get):
        res = self.client.get("/api/recommendations/followed-people/")
        self.assertEqual(res.data, [
            {"key": "follow-525", "label": "New from A Director", "items": [], "unavailable": True},
        ])

    @patch("userdata.tmdb_client._get")
    def test_talk_show_appearances_are_left_out(self, mock_get):
        mock_get.return_value = {"cast": [
            {"id": 9, "media_type": "tv", "name": "Late Show", "genre_ids": [10767], "first_air_date": _day(-5)},
            {"id": 5, "media_type": "movie", "title": "Real Work", "release_date": _day(-5)},
        ]}
        self.assertEqual(self._titles(), ["Real Work"])
