"""demo-seed: `manage.py seed_demo` creates an account with a realistic,
recent library from bundled data, through the restore's bulk views, with no
TMDB call, and leaves nothing behind when it fails."""
import io
from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth.models import User
from django.core.management import call_command
from django.core.management.base import CommandError
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.test import APITestCase

from userdata import ratings_views, tmdb_client
from userdata.management.commands.seed_demo import HISTORY_DAYS, WATCHED, load_data
from userdata.metadata_backfill import backfill_entries
from userdata.models import (
    AbandonedEntry, EpisodeProgress, FollowedPerson, RatingEntry, TmdbTitleBudget, TMDBMediaCache, UserList,
    WatchedEntry, WatchlistEntry,
)

PASSWORD = "Xk9#mQ2vTz8p"


def seed(username, *args, password=PASSWORD):
    out = io.StringIO()
    call_command("seed_demo", username, *args, "--password-stdin", stdin=io.StringIO(password + "\n"), stdout=out)
    return out.getvalue()


def no_tmdb(*args, **kwargs):
    raise AssertionError("seed_demo called TMDB")


class SeedDemoTests(APITestCase):
    def setUp(self):
        patcher = patch.object(tmdb_client._session, "request", side_effect=no_tmdb)
        self.tmdb = patcher.start()
        self.addCleanup(patcher.stop)

    def test_seeds_every_collection_over_two_years(self):
        out = seed("demo")
        self.assertIn("Created account demo", out)
        user = User.objects.get(username="demo")
        self.assertTrue(user.check_password(PASSWORD))

        watched = WatchedEntry.objects.filter(user=user)
        self.assertEqual(watched.count(), WATCHED)
        now = timezone.now()
        times = sorted(watched.values_list("watched_at", flat=True))
        self.assertGreaterEqual(times[0], now - timedelta(days=HISTORY_DAYS + 1))
        self.assertLess(times[-1], now)
        self.assertGreater(times[-1] - times[0], timedelta(days=600))
        self.assertTrue(all(e.watched_tz and e.runtime_minutes for e in watched))
        self.assertGreater(watched.exclude(platform__isnull=True).exclude(platform="").count(), WATCHED // 2)

        ratings = RatingEntry.objects.filter(user=user)
        self.assertGreater(ratings.count(), WATCHED // 2)
        watched_keys = set(watched.values_list("media_id", "media_type"))
        self.assertTrue(any((r.media_id, r.media_type) not in watched_keys for r in ratings))
        self.assertTrue(ratings.exclude(review="").exists())

        self.assertGreaterEqual(WatchlistEntry.objects.filter(user=user).count(), 20)
        self.assertTrue(WatchlistEntry.objects.filter(user=user, pinned_at__isnull=False).exists())
        self.assertGreater(AbandonedEntry.objects.filter(user=user).count(), 0)
        lists = UserList.objects.filter(user=user)
        self.assertEqual(lists.count(), 4)
        self.assertTrue(all(lst.items.exists() for lst in lists))
        follows = FollowedPerson.objects.filter(user=user)
        self.assertEqual(follows.count(), len(load_data()["people"]))
        self.assertGreater(len(set(follows.values_list("scope", flat=True))), 1)
        self.assertEqual(EpisodeProgress.objects.filter(user=user).count(), len(load_data()["shows"]))
        self.tmdb.assert_not_called()

    def test_queues_nothing_on_commit(self):
        """The bulk views' refresh would call TMDB from the command's process
        and hold its exit open; the server starts the first refresh instead."""
        with self.captureOnCommitCallbacks(execute=False) as callbacks:
            seed("demo")
        self.assertEqual(callbacks, [])

    def test_existing_username_is_refused_and_unchanged(self):
        alice = User.objects.create_user(username="alice", password="Other#pass77")
        with self.assertRaises(CommandError):
            seed("alice")
        alice.refresh_from_db()
        self.assertTrue(alice.check_password("Other#pass77"))
        self.assertFalse(WatchedEntry.objects.filter(user=alice).exists())

    def test_weak_password_creates_nothing(self):
        with self.assertRaises(CommandError) as ctx:
            seed("weak", password="123")
        self.assertIn("password", str(ctx.exception))
        self.assertFalse(User.objects.filter(username="weak").exists())
        self.assertFalse(TMDBMediaCache.objects.exists())

    def test_failing_bulk_write_rolls_back_the_account(self):
        refused = lambda request: Response({"detail": "nope"}, status=400)  # noqa: E731
        with patch.object(ratings_views, "bulk_ratings", refused), self.assertRaises(CommandError):
            seed("halfway")
        self.assertFalse(User.objects.filter(username="halfway").exists())
        self.assertFalse(WatchedEntry.objects.exists())
        self.assertFalse(TMDBMediaCache.objects.exists())

    def test_title_details_stored_so_backfill_needs_no_fetch(self):
        seed("demo")
        user = User.objects.get(username="demo")
        entries = list(WatchedEntry.objects.filter(user=user))
        self.assertEqual(
            TMDBMediaCache.objects.count(), len({(t["id"], t["type"]) for t in load_data()["titles"]}),
        )
        self.assertTrue(backfill_entries(entries).complete)
        self.assertTrue(all(e.original_language and e.release_year is not None for e in entries))
        self.assertTrue(any(e.genre_ids for e in entries))
        self.assertFalse(TmdbTitleBudget.objects.filter(user=user).exists())
        self.tmdb.assert_not_called()

    def test_same_seed_same_titles(self):
        seed("one", "--seed", "7")
        seed("two", "--seed", "7")
        seed("three", "--seed", "8")

        def titles(name):
            return set(WatchedEntry.objects.filter(user__username=name).values_list("media_id", "media_type"))

        self.assertEqual(titles("one"), titles("two"))
        self.assertNotEqual(titles("one"), titles("three"))


class DemoDataTests(APITestCase):
    def test_bundled_data_is_well_formed(self):
        data = load_data()
        keys = [(t["id"], t["type"]) for t in data["titles"]]
        self.assertEqual(len(keys), len(set(keys)))
        self.assertGreater(len(keys), WATCHED + 40)
        for t in data["titles"]:
            self.assertIn(t["type"], ("movie", "tv"))
            self.assertGreater(t["id"], 0)
            self.assertTrue(t["title"] and t["posterPath"])
            self.assertTrue(0 <= t["voteAverage"] <= 10)
            self.assertGreater(t["runtime"], 0)
        tv = {t["id"] for t in data["titles"] if t["type"] == "tv"}
        self.assertTrue(all(s["id"] in tv and s["seasons"] for s in data["shows"]))
        self.assertTrue(all(p["scope"] in ("all", "acting", "directing_writing") for p in data["people"]))
