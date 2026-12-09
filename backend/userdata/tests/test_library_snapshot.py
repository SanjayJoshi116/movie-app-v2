from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth.models import User
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from userdata.models import AbandonedEntry, RatingEntry, UserList, UserListItem, WatchedEntry, WatchlistEntry

URL = "/api/library/snapshot/"
PASSWORD = "Xk9#mQ2vTz8p"


class LibrarySnapshotTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="pat", password=PASSWORD)
        self.other = User.objects.create_user(username="sam", password=PASSWORD)
        self.client.force_authenticate(user=self.user)
        self.watched_at = timezone.now() - timedelta(days=30)
        for owner in (self.user, self.other):
            WatchlistEntry.objects.create(user=owner, media_id=10, media_type="movie", title="Old", vote_average=0)
            WatchedEntry.objects.create(
                user=owner, media_id=10, media_type="movie", title="Old", vote_average=0,
                watched_at=self.watched_at, watched_tz="Europe/Paris", runtime_minutes=120, platform="Netflix",
            )
            lst = UserList.objects.create(user=owner, name="Mine")
            UserListItem.objects.create(user_list=lst, media_id=10, media_type="movie", title="Old")
            RatingEntry.objects.create(
                user=owner, media_id=10, media_type="movie", title="Old", user_rating=8, review="Good",
            )

    def _post(self, **fields):
        body = {"mediaId": 10, "mediaType": "movie", "title": "New", "posterPath": "/p.jpg", "voteAverage": 7.4}
        body.update(fields)
        return self.client.post(URL, body, format="json")

    def _mine(self, model):
        if model is UserListItem:
            return model.objects.get(user_list__user=self.user)
        return model.objects.get(user=self.user)

    def test_updates_every_collection(self):
        res = self._post()
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data, {"updated": 4})
        for model in (WatchlistEntry, WatchedEntry, UserListItem):
            row = self._mine(model)
            self.assertEqual((row.title, row.poster_path, row.vote_average), ("New", "/p.jpg", 7.4))
        self.assertEqual(self._mine(RatingEntry).title, "New")

    def test_updates_the_didnt_finish_shelf(self):
        AbandonedEntry.objects.create(user=self.user, media_id=20, media_type="movie", title="Old", vote_average=0)
        AbandonedEntry.objects.create(user=self.other, media_id=20, media_type="movie", title="Old", vote_average=0)
        res = self._post(mediaId=20)
        self.assertEqual(res.data, {"updated": 1})
        row = AbandonedEntry.objects.get(user=self.user)
        self.assertEqual((row.title, row.poster_path, row.vote_average), ("New", "/p.jpg", 7.4))
        self.assertEqual(AbandonedEntry.objects.get(user=self.other).title, "Old")

    def test_other_users_untouched(self):
        self._post()
        for model, owner_field in (
            (WatchlistEntry, "user"), (WatchedEntry, "user"), (UserListItem, "user_list__user"), (RatingEntry, "user"),
        ):
            row = model.objects.get(**{owner_field: self.other})
            self.assertEqual(row.title, "Old")
        self.assertEqual(WatchlistEntry.objects.get(user=self.other).vote_average, 0)

    def test_blank_poster_and_title_never_erase(self):
        WatchlistEntry.objects.filter(user=self.user).update(poster_path="/keep.jpg")
        res = self._post(title="  ", posterPath=None, voteAverage=None)
        self.assertEqual(res.data, {"updated": 0})
        row = self._mine(WatchlistEntry)
        self.assertEqual((row.title, row.poster_path), ("Old", "/keep.jpg"))
        self._post(title="", posterPath="")
        self.assertEqual(self._mine(WatchlistEntry).poster_path, "/keep.jpg")

    def test_score_rules(self):
        self._post(title="Old", posterPath=None, voteAverage=7.31)  # 0 -> value
        self.assertEqual(self._mine(WatchlistEntry).vote_average, 7.31)
        res = self._post(title="Old", posterPath=None, voteAverage=7.36)  # under 0.1: ignored
        self.assertEqual(res.data, {"updated": 0})
        self.assertEqual(self._mine(WatchlistEntry).vote_average, 7.31)
        self._post(title="Old", posterPath=None, voteAverage=7.41)  # 0.1 step: applied
        self.assertEqual(self._mine(WatchlistEntry).vote_average, 7.41)
        self._post(title="Old", posterPath=None, voteAverage=None)  # unknown: kept
        self.assertEqual(self._mine(WatchlistEntry).vote_average, 7.41)

    def test_only_changed_fields_written(self):
        WatchlistEntry.objects.filter(user=self.user).update(vote_average=7.3, poster_path="/old.jpg")
        self._post(title="Old", posterPath="/new.jpg", voteAverage=7.35)
        row = self._mine(WatchlistEntry)
        self.assertEqual((row.poster_path, row.vote_average), ("/new.jpg", 7.3))

    def test_other_fields_unchanged(self):
        self._post()
        watched = self._mine(WatchedEntry)
        self.assertEqual(watched.watched_at, self.watched_at)
        self.assertEqual((watched.watched_tz, watched.runtime_minutes, watched.platform),
                         ("Europe/Paris", 120, "Netflix"))
        rating = self._mine(RatingEntry)
        self.assertEqual((rating.user_rating, rating.review), (8, "Good"))

    def test_no_recommendations_refresh(self):
        with patch("userdata.signals.schedule_refresh") as scheduled, \
                patch("userdata.recommendations.request_refresh") as requested, \
                self.captureOnCommitCallbacks(execute=True):
            self._post()
        scheduled.assert_not_called()
        requested.assert_not_called()

    def test_title_not_in_library(self):
        res = self._post(mediaId=99)
        self.assertEqual(res.data, {"updated": 0})

    def test_bad_input(self):
        WatchlistEntry.objects.filter(user=self.user).update(title="Kept")
        for fields in (
            {"mediaType": "game"},
            {"mediaId": 0},
            {"mediaId": 2_147_483_648},
            {"voteAverage": "NaN"},
            {"voteAverage": 11},
            {"posterPath": "/" + "x" * 500},
            {"title": "t" * 501},
        ):
            res = self._post(**fields)
            self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST, fields)
        self.assertEqual(self._mine(WatchlistEntry).title, "Kept")

    def test_requires_auth(self):
        self.client.force_authenticate(user=None)
        self.assertEqual(self._post().status_code, status.HTTP_401_UNAUTHORIZED)
