"""rewatches: later viewings beside the first watch, which never changes."""
import threading
from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth.models import User
from django.core.cache import cache
from django.db import connection
from django.utils import timezone
from rest_framework.test import APIClient, APITestCase, APITransactionTestCase

from userdata import library_limits, rewatch_views
from userdata.models import Rewatch, WatchedEntry

PASSWORD = "Xk9#mQ2vTz8p"
URL = "/api/rewatches/"


def _watch(user, media_id=949, media_type="movie", **fields):
    return WatchedEntry.objects.create(user=user, media_id=media_id, media_type=media_type, title="Heat", **fields)


class RewatchTestCase(APITestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.user = User.objects.create_user(username="rosa", password=PASSWORD)
        self.other = User.objects.create_user(username="otto", password=PASSWORD)
        self.client.force_authenticate(user=self.user)

    def log(self, media_id=949, media_type="movie", headers=None, **body):
        body = {"mediaId": media_id, "mediaType": media_type, **body}
        return self.client.post(URL, body, format="json", headers=headers or {})


class RewatchTests(RewatchTestCase):
    def test_logs_beside_the_first_watch(self):
        first = _watch(self.user, watched_at=timezone.now() - timedelta(days=700), platform="Cinema")
        before = WatchedEntry.objects.values().get(pk=first.pk)
        res = self.log(runtimeMinutes=170, platform="Netflix", headers={"X-Timezone": "Asia/Kolkata"})
        self.assertEqual(res.status_code, 201)
        body = res.json()
        self.assertEqual(
            (body["mediaId"], body["mediaType"], body["runtimeMinutes"], body["platform"], body["watchedTz"]),
            (949, "movie", 170, "Netflix", "Asia/Kolkata"),
        )
        self.assertEqual(WatchedEntry.objects.values().get(pk=first.pk), before)

    def test_bad_zone_is_stored_blank(self):
        _watch(self.user)
        self.assertEqual(self.log(headers={"X-Timezone": "Nowhere/Land"}).json()["watchedTz"], "")

    def test_refused_for_a_title_that_is_not_watched(self):
        _watch(self.other)
        _watch(self.user, media_type="tv")  # the same id as a show
        res = self.log()
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.json()["detail"], rewatch_views.NOT_WATCHED)
        self.assertFalse(Rewatch.objects.exists())

    def test_refuses_bad_values(self):
        _watch(self.user)
        later = (timezone.now() + timedelta(days=1)).isoformat()
        for bad in (
            {"watchedAt": later}, {"watchedAt": "1850-01-01T12:00:00Z"}, {"runtimeMinutes": -1},
            {"platform": "x" * 101}, {"mediaId": 0}, {"mediaType": "book"},
        ):
            with self.subTest(bad=bad):
                body = {"mediaId": 949, "mediaType": "movie", **bad}
                self.assertEqual(self.client.post(URL, body, format="json").status_code, 400)
        self.assertFalse(Rewatch.objects.exists())

    def test_the_same_time_is_one_rewatch(self):
        _watch(self.user)
        at = "2025-06-01T12:00:00Z"
        first, again = self.log(watchedAt=at), self.log(watchedAt=at)
        self.assertEqual((first.status_code, again.status_code), (201, 200))
        self.assertEqual(first.json()["id"], again.json()["id"])

    def test_list_is_the_users_own_newest_first_and_filters_by_title(self):
        for user in (self.user, self.other):
            _watch(user)
            _watch(user, media_id=680)
        for media_id, year in ((949, 2022), (680, 2023), (949, 2024)):
            self.log(media_id, watchedAt=f"{year}-01-01T12:00:00Z")
        Rewatch.objects.create(user=self.other, media_id=949, media_type="movie")
        rows = self.client.get(URL).json()
        self.assertEqual([r["mediaId"] for r in rows["results"]], [949, 680, 949])
        one = self.client.get(URL, {"mediaId": 949, "mediaType": "movie"}).json()
        self.assertEqual((one["count"], [r["watchedAt"][:4] for r in one["results"]]), (2, ["2024", "2022"]))
        self.assertEqual(self.client.get(URL, {"mediaId": "x"}).status_code, 400)

    def test_remove_one(self):
        watch = _watch(self.user)
        keep, gone = (self.log(watchedAt=f"202{n}-01-01T12:00:00Z").json()["id"] for n in (2, 4))
        theirs = Rewatch.objects.create(user=self.other, media_id=949, media_type="movie")
        self.assertEqual(self.client.delete(f"{URL}{theirs.pk}/").status_code, 404)
        self.assertEqual(self.client.delete(f"{URL}{gone}/").status_code, 204)
        self.assertEqual(list(Rewatch.objects.filter(user=self.user).values_list("pk", flat=True)), [keep])
        self.assertTrue(WatchedEntry.objects.filter(pk=watch.pk).exists())

    @patch.dict(library_limits.LIMITS, {"rewatches": (1, library_limits.LIMITS["rewatches"][1])})
    def test_limit(self):
        _watch(self.user)
        self.assertEqual(self.log(watchedAt="2022-01-01T12:00:00Z").status_code, 201)
        self.assertEqual(self.log(watchedAt="2023-01-01T12:00:00Z").status_code, 400)

    def test_needs_an_account(self):
        self.client.force_authenticate(user=None)
        self.assertEqual(self.client.get(URL).status_code, 401)


class RemovalTests(RewatchTestCase):
    """Every path that removes a watch takes its rewatches, and only those."""

    def setUp(self):
        super().setUp()
        for user in (self.user, self.other):
            for media_id in (949, 680):
                _watch(user, media_id=media_id)
                Rewatch.objects.create(user=user, media_id=media_id, media_type="movie")

    def left(self, user):
        return sorted(Rewatch.objects.filter(user=user).values_list("media_id", flat=True))

    def test_unmarking_one_title(self):
        entry = WatchedEntry.objects.get(user=self.user, media_id=949)
        self.client.delete(f"/api/watched/{entry.pk}/")
        self.assertEqual((self.left(self.user), self.left(self.other)), ([680], [680, 949]))

    def test_bulk_remove(self):
        body = {"items": [{"mediaId": 949, "mediaType": "movie"}]}
        self.assertEqual(self.client.post("/api/watched/bulk-remove/", body, format="json").json(), {"removed": 1})
        self.assertEqual((self.left(self.user), self.left(self.other)), ([680], [680, 949]))

    def test_clearing_the_history(self):
        self.assertEqual(self.client.delete("/api/watched/clear/").json(), {"deleted": 2})
        self.assertEqual((self.left(self.user), self.left(self.other)), ([], [680, 949]))

    def test_deleting_the_account(self):
        self.user.delete()
        self.assertEqual(list(Rewatch.objects.values_list("user_id", flat=True).distinct()), [self.other.pk])


class BulkRewatchTests(RewatchTestCase):
    def restore(self, *entries):
        return self.client.post(f"{URL}bulk/", {"entries": list(entries)}, format="json")

    @staticmethod
    def row(media_id=949, at="2022-01-01T12:00:00Z", **extra):
        return {"mediaId": media_id, "mediaType": "movie", "watchedAt": at, **extra}

    def test_restores_several_viewings_of_one_title_once(self):
        _watch(self.user)
        rows = [
            self.row(watchedTz="Asia/Tokyo", runtimeMinutes=170, platform="Netflix"),
            self.row(at="2024-01-01T12:00:00Z"), self.row(at="2024-01-01T12:00:00Z"),
        ]
        res = self.restore(*rows).json()
        self.assertEqual(
            (res["added"], res["skipped"], res["ignored"], res["overLimit"], res["notAllowed"]), (2, 1, 0, 0, 0),
        )
        kept = Rewatch.objects.get(watched_at__year=2022)
        self.assertEqual((kept.watched_tz, kept.runtime_minutes, kept.platform), ("Asia/Tokyo", 170, "Netflix"))
        again = self.restore(*rows).json()
        self.assertEqual((again["added"], again["skipped"]), (0, 3))

    def test_leaves_out_titles_that_are_not_watched(self):
        _watch(self.user)
        res = self.restore(self.row(), self.row(680), self.row(680, at="2023-01-01T12:00:00Z")).json()
        self.assertEqual((res["added"], res["skipped"], res["notAllowed"]), (1, 0, 2))
        self.assertEqual(list(Rewatch.objects.values_list("media_id", flat=True)), [949])

    def test_needs_a_time(self):
        _watch(self.user)
        self.assertEqual(self.restore({"mediaId": 949, "mediaType": "movie"}).status_code, 400)

    @patch.dict(library_limits.LIMITS, {"rewatches": (1, library_limits.LIMITS["rewatches"][1])})
    def test_stops_at_the_limit(self):
        _watch(self.user)
        res = self.restore(self.row(), self.row(at="2023-01-01T12:00:00Z")).json()
        self.assertEqual((res["added"], res["overLimit"]), (1, 1))

    def test_other_bulk_answers_keep_their_shape(self):
        body = {"entries": [{"mediaId": 1, "mediaType": "movie", "title": "T"}]}
        self.assertNotIn("notAllowed", self.client.post("/api/watched/bulk/", body, format="json").json())


class RewatchStatsTests(RewatchTestCase):
    def stats(self, **headers):
        with patch("userdata.stats_views.request_backfill"), \
                patch("userdata.tmdb_client.cached_genre_names", return_value={18: "Drama"}):
            return self.client.get("/api/stats/", headers=headers).json()

    def test_every_viewing_counts_for_activity_and_hours_only(self):
        now = timezone.now()
        _watch(self.user, watched_at=now - timedelta(days=70), runtime_minutes=120, genre_ids=[18], platform="Cinema")
        Rewatch.objects.create(
            user=self.user, media_id=949, media_type="movie", watched_at=now - timedelta(days=5),
            runtime_minutes=120, platform="Netflix",
        )
        Rewatch.objects.create(user=self.user, media_id=949, media_type="movie", watched_at=now - timedelta(days=3))
        data = self.stats()
        self.assertEqual((data["totalWatched"], data["moviesCount"], data["rewatchCount"]), (1, 1, 2))
        self.assertEqual((data["totalRuntimeMinutes"], data["runtimeMissing"]), (240, 1))
        self.assertEqual(sum(m["count"] for m in data["monthlyActivity"]), 3)
        self.assertEqual(sum(d["count"] for d in data["dailyActivity"]), 3)
        self.assertEqual([g["count"] for g in data["topGenres"]], [1])
        self.assertEqual(data["platformBreakdown"], [{"platform": "Cinema", "count": 1}])

    def test_a_viewing_counts_on_the_day_of_its_own_zone(self):
        noon = timezone.now().replace(hour=12, minute=0, second=0, microsecond=0) - timedelta(days=10)
        _watch(self.user, watched_at=noon, watched_tz="UTC")
        # 23:00 UTC is already the next day in Tokyo.
        Rewatch.objects.create(
            user=self.user, media_id=949, media_type="movie", watched_at=noon.replace(hour=23), watched_tz="Asia/Tokyo",
        )
        days = [d["date"] for d in self.stats()["dailyActivity"]]
        self.assertEqual(days, [noon.date().isoformat(), (noon.date() + timedelta(days=1)).isoformat()])


class UnmarkRaceTests(APITransactionTestCase):
    """A rewatch logged while its title is unmarked never outlives the watch."""

    def test_unmark_during_a_rewatch(self):
        user = User.objects.create_user(username="race", password=PASSWORD)
        entry = _watch(user)
        started = threading.Event()
        codes = []

        def call(method, url, body=None):
            try:
                client = APIClient()
                client.force_authenticate(user=user)
                codes.append(getattr(client, method)(url, body, format="json").status_code)
            finally:
                connection.close()

        unmark = threading.Thread(target=call, args=("delete", f"/api/watched/{entry.pk}/"))
        real = rewatch_views._watched_keys

        def hold(*args):
            keys = real(*args)  # the watch's row is locked from here
            unmark.start()
            started.set()
            unmark.join(timeout=0.5)  # blocked by that lock
            return keys

        with patch.object(rewatch_views, "_watched_keys", hold):
            log = threading.Thread(target=call, args=("post", URL, {"mediaId": 949, "mediaType": "movie"}))
            log.start()
            self.assertTrue(started.wait(10))
            log.join(10)
        unmark.join(10)
        self.assertEqual(sorted(codes), [201, 204])
        self.assertFalse(Rewatch.objects.exists())
