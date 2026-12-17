from unittest.mock import patch

from django.contrib.auth.models import User
from django.core.cache import cache
from django.db import DatabaseError
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken

from userdata.models import (
    AbandonedEntry,
    DismissedRecommendation,
    EpisodeProgress,
    FollowedCompany,
    FollowedPerson,
    HiddenSuggestion,
    LoginFailure,
    MutedTitle,
    RatingEntry,
    Rewatch,
    StreamingService,
    TMDBProfile,
    UserList,
    UserListItem,
    WatchedEntry,
    WatchlistEntry,
)

PASSWORD = "Xk9#mQ2vTz8p"
URL = "/api/auth/clear-library/"
CLEARED = (
    WatchedEntry, WatchlistEntry, RatingEntry, UserListItem, UserList, FollowedPerson, EpisodeProgress, AbandonedEntry,
    MutedTitle, DismissedRecommendation, FollowedCompany, StreamingService, HiddenSuggestion, Rewatch,
)


def _fill(user, n=2):
    WatchedEntry.objects.bulk_create(
        [WatchedEntry(user=user, media_id=i, media_type="movie", title="w") for i in range(1, n + 1)]
    )
    Rewatch.objects.bulk_create([Rewatch(user=user, media_id=i, media_type="movie") for i in range(1, n + 1)])
    WatchlistEntry.objects.bulk_create(
        [WatchlistEntry(user=user, media_id=i, media_type="tv", title="l") for i in range(1, n + 1)]
    )
    RatingEntry.objects.bulk_create(
        [RatingEntry(user=user, media_id=i, media_type="movie", title="r", user_rating=7) for i in range(1, n + 1)]
    )
    for j in range(n):
        lst = UserList.objects.create(user=user, name=f"List {j}")
        UserListItem.objects.bulk_create(
            [UserListItem(user_list=lst, media_id=i, media_type="movie", title="i") for i in range(1, 4)]
        )
    FollowedPerson.objects.bulk_create(
        [FollowedPerson(user=user, person_id=i, name="p") for i in range(1, n + 1)]
    )
    FollowedCompany.objects.bulk_create(
        [FollowedCompany(user=user, company_id=i, name="s") for i in range(1, n + 1)]
    )
    StreamingService.objects.bulk_create(
        [StreamingService(user=user, provider_id=i, name="v") for i in range(1, n + 1)]
    )
    EpisodeProgress.objects.bulk_create([EpisodeProgress(user=user, show_id=i) for i in range(1, n + 1)])
    AbandonedEntry.objects.bulk_create(
        [AbandonedEntry(user=user, media_id=100 + i, media_type="movie", title="a") for i in range(1, n + 1)]
    )
    MutedTitle.objects.bulk_create(
        [MutedTitle(user=user, media_id=200 + i, media_type="movie", title="m") for i in range(1, n + 1)]
    )
    DismissedRecommendation.objects.bulk_create(
        [DismissedRecommendation(user=user, media_id=300 + i, media_type="movie", title="d") for i in range(1, n + 1)]
    )
    HiddenSuggestion.objects.bulk_create([HiddenSuggestion(user=user, person_id=i, name="h") for i in range(1, n + 1)])


def _owned(user):
    return {
        "watched": WatchedEntry.objects.filter(user=user).count(),
        "watchlist": WatchlistEntry.objects.filter(user=user).count(),
        "ratings": RatingEntry.objects.filter(user=user).count(),
        "lists": UserList.objects.filter(user=user).count(),
        "listItems": UserListItem.objects.filter(user_list__user=user).count(),
        "followed": FollowedPerson.objects.filter(user=user).count(),
        "followedStudios": FollowedCompany.objects.filter(user=user).count(),
        "services": StreamingService.objects.filter(user=user).count(),
        "episodeProgress": EpisodeProgress.objects.filter(user=user).count(),
        "didntFinish": AbandonedEntry.objects.filter(user=user).count(),
        "muted": MutedTitle.objects.filter(user=user).count(),
        "dismissed": DismissedRecommendation.objects.filter(user=user).count(),
        "hiddenPeople": HiddenSuggestion.objects.filter(user=user).count(),
        "rewatches": Rewatch.objects.filter(user=user).count(),
    }


ZERO = dict.fromkeys(
    ("watched", "watchlist", "ratings", "lists", "listItems", "followed", "followedStudios", "services",
     "episodeProgress", "didntFinish", "muted", "dismissed", "hiddenPeople", "rewatches"), 0,
)


class ClearLibraryTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.user = User.objects.create_user(username="clara", email="clara@example.com", password=PASSWORD,
                                             first_name="Clara")
        self.other = User.objects.create_user(username="otto", password=PASSWORD)
        _fill(self.user)
        _fill(self.other)
        self.client.force_authenticate(user=self.user)

    def _clear(self, data):
        with patch("userdata.auth_views.schedule_refresh") as refresh:
            res = self.client.post(URL, data, format="json")
        return res, refresh

    def test_clears_all_six_with_counts(self):
        res, refresh = self._clear({"password": PASSWORD})
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data, {
            "watched": 2, "watchlist": 2, "ratings": 2, "lists": 2,
            "listItems": 6, "followed": 2, "followedStudios": 2, "services": 2, "episodeProgress": 2,
            "didntFinish": 2, "muted": 2, "dismissed": 2, "hiddenPeople": 2, "rewatches": 2,
        })
        self.assertEqual(_owned(self.user), ZERO)
        refresh.assert_called_once_with(self.user.id)

    def test_other_accounts_untouched(self):
        before = _owned(self.other)
        self._clear({"password": PASSWORD})
        self.assertEqual(_owned(self.other), before)

    def test_account_profile_tmdb_and_tokens_kept(self):
        TMDBProfile.objects.create(user=self.user, session_id="sess-123")
        refresh_token = RefreshToken.for_user(self.user)
        res, _ = self._clear({"password": PASSWORD})
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertEqual((self.user.first_name, self.user.email), ("Clara", "clara@example.com"))
        self.assertEqual(TMDBProfile.objects.get(user=self.user).session_id, "sess-123")
        self.assertTrue(OutstandingToken.objects.filter(user=self.user, jti=refresh_token["jti"]).exists())
        self.assertFalse(BlacklistedToken.objects.filter(token__user=self.user).exists())

    def test_wrong_password_refused_and_counted(self):
        before = _owned(self.user)
        res, refresh = self._clear({"password": "wrong-pass"})
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(_owned(self.user), before)
        self.assertEqual(LoginFailure.objects.get().count, 1)
        refresh.assert_not_called()

    def test_missing_password_refused_not_counted(self):
        before = _owned(self.user)
        for body in ({}, {"password": ""}):
            res, _ = self._clear(body)
            self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(_owned(self.user), before)
        self.assertFalse(LoginFailure.objects.exists())

    def test_at_the_limit_answers_429_before_the_password(self):
        before = _owned(self.user)
        with self.settings(LOGIN_FAILURE_LIMIT=2):
            for _ in range(2):
                self._clear({"password": "wrong-pass"})
            res, _ = self._clear({"password": PASSWORD})
        self.assertEqual(res.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertIn("Retry-After", res)
        self.assertEqual(_owned(self.user), before)

    def test_failure_midway_rolls_everything_back(self):
        before = _owned(self.user)
        # Lists are cleared after watched, watchlist, ratings and list items.
        with patch.object(UserList.objects, "filter", side_effect=DatabaseError("boom")), \
                patch("userdata.auth_views.schedule_refresh"), self.assertRaises(DatabaseError):
            self.client.post(URL, {"password": PASSWORD}, format="json")
        self.assertEqual(_owned(self.user), before)

    def test_one_refresh_for_many_rows(self):
        WatchedEntry.objects.bulk_create(
            [WatchedEntry(user=self.user, media_id=i, media_type="tv", title="w") for i in range(1, 501)]
        )
        with patch("userdata.signals.schedule_refresh") as signal_refresh, \
                patch("userdata.auth_views.schedule_refresh") as refresh:
            res = self.client.post(URL, {"password": PASSWORD}, format="json")
        self.assertEqual(res.data["watched"], 502)
        refresh.assert_called_once_with(self.user.id)
        signal_refresh.assert_not_called()

    def test_empty_library_zero_counts(self):
        empty = User.objects.create_user(username="nobody", password=PASSWORD)
        self.client.force_authenticate(user=empty)
        res, refresh = self._clear({"password": PASSWORD})
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data, ZERO)
        refresh.assert_not_called()

    def test_json_array_body_is_400(self):
        res, _ = self._clear([PASSWORD])
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(_owned(self.user)["watched"], 2)

    def test_needs_sign_in(self):
        self.client.force_authenticate(user=None)
        res = self.client.post(URL, {"password": PASSWORD}, format="json")
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)


class RawDeleteSafetyTests(APITestCase):
    def test_only_list_items_reference_the_cleared_models(self):
        # clear_library's raw deletes skip cascades: a model pointing at one of
        # these would need .delete() back (list items go before their lists).
        refs = {
            (model.__name__, f.related_model.__name__)
            for model in CLEARED
            for f in model._meta.get_fields()
            if f.auto_created and not f.concrete
        }
        self.assertEqual(refs, {("UserList", "UserListItem")})
