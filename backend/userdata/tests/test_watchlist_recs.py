"""watchlist-in-recs: watchlist titles seed their own For You sections, are
never recommended, and watchlist writes schedule no refresh. TMDB is mocked."""
import itertools
import threading
from datetime import timedelta
from unittest.mock import patch

import requests
from django.contrib.auth.models import User
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APITestCase

from userdata import recommendations
from userdata.metadata_backfill import BackfillResult
from userdata.models import (
    AbandonedEntry, RatingEntry, TMDBMediaCache, UserRecommendationCache, WatchedEntry, WatchlistEntry,
)
from userdata.tmdb_client import STATIC_GENRE_NAMES


def _http_error(status):
    response = requests.Response()
    response.status_code = status
    return requests.HTTPError(response=response)


class _Base(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="wl", password="Xk9#mQ2vTz8p")
        self.similar_paths = []
        self.discover_ids = []  # what discover will return, per call
        self.missing = set()  # similar paths that 404
        lock = threading.Lock()
        ids = itertools.count(700_000)

        def discover(media_type, with_genres, page=1, extra=None):
            return [{"id": i, "title": "d", "vote_average": 7, "popularity": 1, "genre_ids": []}
                    for i in self.discover_ids]

        def get(path, params=None, timeout=10):
            with lock:
                self.similar_paths.append(path)
                if path in self.missing:
                    raise _http_error(404)
                n = [next(ids) for _ in range(3)]
            return {"results": [{"id": i, "title": "x", "name": "x", "vote_average": 7, "media_type": "movie"}
                                for i in n], "cast": []}

        for p in (
            patch.object(recommendations.tmdb_client, "discover", side_effect=discover),
            patch.object(recommendations.tmdb_client, "_get", side_effect=get),
            patch.object(recommendations.tmdb_client, "cached_genre_names", return_value=dict(STATIC_GENRE_NAMES)),
            patch.object(recommendations, "backfill_entries", return_value=BackfillResult()),
        ):
            p.start()
            self.addCleanup(p.stop)
        WatchedEntry.objects.create(user=self.user, media_id=1, media_type="movie", title="Seed", genre_ids=[18])
        TMDBMediaCache.objects.create(media_id=1, media_type="movie", genre_ids=[18], top_cast=[])

    def add(self, media_id, media_type="movie", days_ago=0, title=None):
        return WatchlistEntry.objects.create(
            user=self.user, media_id=media_id, media_type=media_type,
            title=f"W{media_id}" if title is None else title, added_at=timezone.now() - timedelta(days=days_ago),
        )

    def keys(self):
        return [s["key"] for s in recommendations._compute_for_you(self.user)]


class WatchlistSectionTests(_Base):
    def test_two_newest_seed_sections_after_because_you_watched(self):
        self.add(10, days_ago=3)
        self.add(11, "tv", days_ago=1, title="Severance")
        self.add(12, days_ago=0, title="Arrival")
        sections = recommendations._compute_for_you(self.user)
        keys = [s["key"] for s in sections]
        self.assertIn("watchlist-movie-12", keys)
        self.assertIn("watchlist-tv-11", keys)
        self.assertNotIn("watchlist-movie-10", keys)
        self.assertGreater(keys.index("watchlist-movie-12"), keys.index("because-movie-1"))
        labels = {s["key"]: s["label"] for s in sections}
        self.assertEqual(labels["watchlist-movie-12"], "Because Arrival is on your watchlist")
        self.assertIn("/tv/11/recommendations", self.similar_paths)
        self.assertIn("/movie/12/similar", self.similar_paths)

    def test_rated_watched_or_shelved_watchlist_titles_seed_nothing(self):
        self.add(20, days_ago=4)
        self.add(21, days_ago=3)
        self.add(22, days_ago=2)
        self.add(23, days_ago=1)
        RatingEntry.objects.create(user=self.user, media_id=23, media_type="movie", title="R", user_rating=8)
        WatchedEntry.objects.create(user=self.user, media_id=22, media_type="movie", title="W")
        AbandonedEntry.objects.create(user=self.user, media_id=21, media_type="movie", title="A")
        keys = self.keys()
        self.assertEqual([k for k in keys if k.startswith("watchlist-")], ["watchlist-movie-20"])

    def test_blank_title_gets_the_fallback_label(self):
        self.add(30, title="")
        labels = [s["label"] for s in recommendations._compute_for_you(self.user)]
        self.assertIn("Because Untitled (#30) is on your watchlist", labels)

    def test_empty_watchlist_no_section(self):
        self.assertFalse([k for k in self.keys() if k.startswith("watchlist-")])

    def test_a_title_tmdb_no_longer_has_is_no_section_and_no_outage(self):
        self.add(40)
        self.missing.add("/movie/40/similar")
        health = recommendations.FetchHealth()
        keys = [s["key"] for s in recommendations._compute_for_you(self.user, health)]
        self.assertNotIn("watchlist-movie-40", keys)
        self.assertFalse(health.failed)


class WatchlistExclusionTests(_Base):
    def test_watchlist_titles_never_fill_a_section(self):
        self.discover_ids = list(range(800, 830))
        for i in range(800, 805):
            self.add(i)
        for_you = recommendations._compute_for_you(self.user)
        WatchedEntry.objects.bulk_create([
            WatchedEntry(user=self.user, media_id=m, media_type="movie", title="S", genre_ids=[18])
            for m in (2, 3)
        ])
        personalized = recommendations._compute_personalized(self.user)
        shown = {(i["id"], i["type"]) for s in for_you + personalized for i in s["items"]}
        self.assertFalse(shown & {(i, "movie") for i in range(800, 805)})
        self.assertTrue(shown & {(i, "movie") for i in range(805, 830)})


@patch("userdata.recommendations._spawn_refresh")
class ServeTimeTests(APITestCase):
    def setUp(self):
        recommendations._computing_users.clear()
        self.addCleanup(recommendations._computing_users.clear)
        self.user = User.objects.create_user(username="serve", password="Xk9#mQ2vTz8p")
        self.client.force_authenticate(user=self.user)
        WatchedEntry.objects.create(user=self.user, media_id=1, media_type="movie", title="Seed")

    def _store(self, for_you, personalized=()):
        UserRecommendationCache.objects.create(
            user=self.user, for_you_json=for_you, personalized_json=list(personalized),
        )

    def test_a_title_added_after_the_compute_is_not_served(self, _spawn):
        self._store(
            [{"key": "a", "label": "A", "items": [{"id": 5, "type": "movie"}, {"id": 5, "type": "tv"}]},
             {"key": "b", "label": "B", "items": [{"id": 6, "type": "movie"}]}],
            [{"key": "c", "label": "C", "items": [{"id": 5, "type": "movie"}, {"id": 7, "type": "movie"}]}],
        )
        WatchlistEntry.objects.create(user=self.user, media_id=5, media_type="movie", title="X")
        WatchlistEntry.objects.create(user=self.user, media_id=6, media_type="movie", title="Y")
        for_you = self.client.get("/api/recommendations/for-you/").data["sections"]
        self.assertEqual(for_you, [{"key": "a", "label": "A", "items": [{"id": 5, "type": "tv"}]}])
        personalized = self.client.get("/api/recommendations/personalized/").data["sections"]
        self.assertEqual(personalized, [{"key": "c", "label": "C", "items": [{"id": 7, "type": "movie"}]}])
        # The stored row itself is untouched.
        self.assertEqual(len(UserRecommendationCache.objects.get(user=self.user).for_you_json), 2)

    def test_a_watchlist_section_leaves_with_its_title(self, _spawn):
        row = {"key": "watchlist-movie-40", "label": "Because Dune is on your watchlist",
               "items": [{"id": 8, "type": "movie"}]}
        other = {"key": "b", "label": "B", "items": [{"id": 9, "type": "movie"}]}
        self._store([row, other])
        entry = WatchlistEntry.objects.create(user=self.user, media_id=40, media_type="movie", title="Dune")
        self.assertEqual(self.client.get("/api/recommendations/for-you/").data["sections"], [row, other])
        entry.delete()
        self.assertEqual(self.client.get("/api/recommendations/for-you/").data["sections"], [other])

    def test_followed_people_sections_skip_the_serve_filter(self, _spawn):
        with patch.object(recommendations, "_serve_sections") as serve:
            res = self.client.get("/api/recommendations/followed-people/")
        self.assertEqual(res.status_code, 200)
        serve.assert_not_called()


class NoRefreshTriggerTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="notrig", password="Xk9#mQ2vTz8p")
        self.client.force_authenticate(user=self.user)

    def test_watchlist_writes_schedule_no_refresh(self):
        item = {"mediaId": 9, "mediaType": "movie", "title": "T", "posterPath": None, "voteAverage": 7}
        with patch.object(recommendations, "request_refresh") as refresh, \
                self.captureOnCommitCallbacks(execute=True):
            created = self.client.post("/api/watchlist/", item, format="json")
            self.assertIn(created.status_code, (200, 201))
            self.client.patch(f"/api/watchlist/{created.data['id']}/", {"pinned": True}, format="json")
            self.client.post("/api/watchlist/bulk/", {"entries": [{**item, "mediaId": 10}]}, format="json")
            self.client.post("/api/watchlist/bulk-remove/", {"items": [{"mediaId": 10, "mediaType": "movie"}]},
                             format="json")
            self.client.delete(f"/api/watchlist/{created.data['id']}/")
            self.client.delete("/api/watchlist/clear/")
        refresh.assert_not_called()
