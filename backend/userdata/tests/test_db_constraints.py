"""db-check-constraints: the database refuses out-of-range library values on
its own, and migration 0044 repairs stored rows before adding the rules."""

import importlib
from unittest import mock

from django.apps import apps
from django.contrib.auth.models import User
from django.db import IntegrityError, connection, transaction
from django.test import TestCase
from rest_framework.test import APITestCase

from ..models import (
    AbandonedEntry,
    DismissedRecommendation,
    EpisodeProgress,
    FollowedPerson,
    MutedTitle,
    RatingEntry,
    Rewatch,
    TMDBMediaCache,
    UserList,
    UserListItem,
    WatchedEntry,
    WatchlistEntry,
)
from ..serializers import BulkWatchlistImportEntrySerializer

NAN = float("nan")
migration = importlib.import_module("userdata.migrations.0044_db_check_constraints")

CONSTRAINED = (
    WatchlistEntry,
    AbandonedEntry,
    MutedTitle,
    DismissedRecommendation,
    WatchedEntry,
    RatingEntry,
    UserListItem,
    TMDBMediaCache,
    Rewatch,
    FollowedPerson,
    EpisodeProgress,
)


class ConstraintTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="cora", password="Xk9#mQ2vTz8p")
        self.user_list = UserList.objects.create(user=self.user, name="L")
        self.next_id = 1

    def make(self, model, **fields):
        """A valid row of `model`, with `fields` overriding the defaults."""
        self.next_id += 1
        owner = {
            UserListItem: {"user_list": self.user_list},
            TMDBMediaCache: {},
        }.get(model, {"user": self.user})
        if model is FollowedPerson:
            base = {"person_id": self.next_id, "name": "P"}
        elif model is EpisodeProgress:
            base = {"show_id": self.next_id}
        else:
            base = {"media_id": self.next_id, "media_type": "movie"}
            if model is RatingEntry:
                base["user_rating"] = 8
            if model not in (MutedTitle, DismissedRecommendation, TMDBMediaCache, Rewatch):
                base["title"] = "T"
        return model.objects.create(**{**owner, **base, **fields})

    def assertRefused(self, model, **fields):
        with self.assertRaises(IntegrityError), transaction.atomic():
            self.make(model, **fields)

    def test_title_identity_refused_everywhere(self):
        for model in CONSTRAINED[:9]:
            with self.subTest(model=model.__name__):
                self.assertRefused(model, media_type="x")
                self.assertRefused(model, media_id=0)
                self.assertRefused(model, media_id=-4)

    def test_vote_average_bounds(self):
        for model in (WatchlistEntry, AbandonedEntry, WatchedEntry, UserListItem):
            with self.subTest(model=model.__name__):
                self.assertRefused(model, vote_average=NAN)
                self.assertRefused(model, vote_average=10.1)
                self.assertRefused(model, vote_average=-0.1)
                self.make(model, vote_average=0)
                self.make(model, vote_average=10)

    def test_list_item_position(self):
        self.assertRefused(UserListItem, position=0)
        self.make(UserListItem, position=None)
        self.make(UserListItem, position=1)

    def test_rating_range_and_half_step(self):
        self.assertRefused(RatingEntry, user_rating=7.3)
        self.assertRefused(RatingEntry, user_rating=0)
        self.assertRefused(RatingEntry, user_rating=10.5)
        self.assertRefused(RatingEntry, user_rating=NAN)
        for value in (0.5, 7.5, 10):
            self.make(RatingEntry, user_rating=value)

    def test_rewatch_runtime(self):
        self.assertRefused(Rewatch, runtime_minutes=-1)
        self.make(Rewatch, runtime_minutes=None)
        self.make(Rewatch, runtime_minutes=0)

    def test_watched_runtime_and_year(self):
        self.assertRefused(WatchedEntry, runtime_minutes=-1)
        self.assertRefused(WatchedEntry, release_year=-2)
        self.assertRefused(WatchedEntry, release_year=3001)
        for fields in (
            {"runtime_minutes": None},
            {"runtime_minutes": 0},
            {"release_year": None},
            {"release_year": -1},
            {"release_year": 0},
            {"release_year": 3000},
        ):
            self.make(WatchedEntry, **fields)

    def test_follow_and_progress_ids_and_scope(self):
        self.assertRefused(FollowedPerson, person_id=0)
        self.assertRefused(FollowedPerson, scope="everything")
        self.assertRefused(EpisodeProgress, show_id=0)
        for scope in ("all", "acting", "directing_writing"):
            self.make(FollowedPerson, scope=scope)


def drop_check_constraints():
    """Inside the test's transaction (rolled back after it), so violating
    rows can be seeded the way an old database holds them."""
    with connection.cursor() as cursor:
        for model in CONSTRAINED:
            for constraint in model._meta.constraints:
                cursor.execute(
                    f'ALTER TABLE "{model._meta.db_table}" DROP CONSTRAINT "{constraint.name}"'
                )


class RepairTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="dana", password="Xk9#mQ2vTz8p")
        self.user_list = UserList.objects.create(user=self.user, name="L")
        drop_check_constraints()

    def watched(self, media_id, **fields):
        return WatchedEntry.objects.create(user=self.user, media_id=media_id, media_type="movie", title="T", **fields)

    def rating(self, media_id, value):
        return RatingEntry.objects.create(
            user=self.user, media_id=media_id, media_type="movie", title="T", user_rating=value
        )

    def repair(self):
        migration.repair(apps, None)

    def test_scores_clamped_nan_first(self):
        nan, high, low, ok = (self.watched(1, vote_average=NAN), self.watched(2, vote_average=11),
                              self.watched(3, vote_average=-3), self.watched(4, vote_average=7.4))
        item = UserListItem.objects.create(user_list=self.user_list, media_id=1, media_type="tv", title="T",
                                           vote_average=NAN)
        self.repair()
        scores = {e.pk: e.vote_average for e in WatchedEntry.objects.all()}
        self.assertEqual(scores, {nan.pk: 0, high.pk: 10, low.pk: 0, ok.pk: 7.4})
        item.refresh_from_db()
        self.assertEqual(item.vote_average, 0)

    def test_ratings_snapped_clamped_and_nan_deleted(self):
        off, high, low, nan, ok = (self.rating(1, 7.3), self.rating(2, 12), self.rating(3, 0.1),
                                   self.rating(4, NAN), self.rating(5, 6.5))
        self.repair()
        ratings = {r.pk: r.user_rating for r in RatingEntry.objects.all()}
        self.assertEqual(ratings, {off.pk: 7.5, high.pk: 10, low.pk: 0.5, ok.pk: 6.5})
        self.assertNotIn(nan.pk, ratings)

    def test_runtime_year_and_scope(self):
        neg = self.watched(1, runtime_minutes=-5, release_year=5000)
        keep = self.watched(2, runtime_minutes=90, release_year=-1)
        zero = self.watched(3, release_year=0)
        follow = FollowedPerson.objects.create(user=self.user, person_id=1, name="P", scope="bogus")
        kept_follow = FollowedPerson.objects.create(user=self.user, person_id=2, name="Q", scope="acting")
        self.repair()
        neg.refresh_from_db()
        keep.refresh_from_db()
        zero.refresh_from_db()
        follow.refresh_from_db()
        kept_follow.refresh_from_db()
        self.assertEqual((neg.runtime_minutes, neg.release_year), (None, -1))
        self.assertEqual((keep.runtime_minutes, keep.release_year), (90, -1))
        self.assertEqual(zero.release_year, 0)
        self.assertEqual((follow.scope, kept_follow.scope), ("all", "acting"))

    def test_impossible_identities_deleted(self):
        bad_type = WatchlistEntry.objects.create(user=self.user, media_id=1, media_type="x", title="T")
        bad_id = MutedTitle.objects.create(user=self.user, media_id=0, media_type="tv")
        good = WatchlistEntry.objects.create(user=self.user, media_id=2, media_type="tv", title="T")
        TMDBMediaCache.objects.create(media_id=-1, media_type="movie")
        FollowedPerson.objects.create(user=self.user, person_id=0, name="P")
        EpisodeProgress.objects.create(user=self.user, show_id=-3)
        self.repair()
        self.assertEqual(list(WatchlistEntry.objects.values_list("pk", flat=True)), [good.pk])
        self.assertFalse(MutedTitle.objects.filter(pk=bad_id.pk).exists())
        self.assertFalse(WatchlistEntry.objects.filter(pk=bad_type.pk).exists())
        self.assertFalse(TMDBMediaCache.objects.exists())
        self.assertFalse(FollowedPerson.objects.exists())
        self.assertFalse(EpisodeProgress.objects.exists())

    def test_clean_rows_untouched(self):
        rows = [
            self.watched(1, vote_average=0, runtime_minutes=None, release_year=None),
            self.watched(2, vote_average=10, runtime_minutes=0, release_year=1999),
        ]
        rating = self.rating(3, 0.5)
        before = list(WatchedEntry.objects.order_by("pk").values()) + list(RatingEntry.objects.values())
        self.repair()
        after = list(WatchedEntry.objects.order_by("pk").values()) + list(RatingEntry.objects.values())
        self.assertEqual(before, after)
        self.assertEqual(len(rows) + 1, len(after))
        self.assertEqual(rating.user_rating, 0.5)


class BulkImportRefusedTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="eli", password="Xk9#mQ2vTz8p")
        self.client.force_authenticate(user=self.user)
        self.client.raise_request_exception = False

    def test_refused_insert_is_500_and_stores_nothing(self):
        def slip(serializer, attrs):
            # A serializer bug: NaN reaches the insert for one entry.
            return {**attrs, "voteAverage": NAN} if attrs["mediaId"] == 2 else attrs

        entries = [{"mediaId": 1, "title": "A"}, {"mediaId": 2, "title": "B"}]
        with mock.patch.object(BulkWatchlistImportEntrySerializer, "validate", slip):
            res = self.client.post("/api/watchlist/bulk/", {"entries": entries, "mediaType": "movie"}, format="json")
        self.assertEqual(res.status_code, 500)
        self.assertFalse(WatchlistEntry.objects.exists())
