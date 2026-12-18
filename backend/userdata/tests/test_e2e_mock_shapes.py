"""The Python e2e suite's mock records must look like what the API sends.

Mocks drifted before (createdAt instead of ratedAt, a removed `watched` flag,
"2024-01" months that made the stats page render NaN) and every e2e test
still passed. The e2e conftest imports playwright, which this job doesn't
install, so its MOCK_* dict literals are read with ast instead of imported.
"""
import ast
import re
from datetime import datetime
from pathlib import Path
from unittest.mock import patch

from django.contrib.auth.models import User
from rest_framework.test import APITestCase

from userdata.models import RatingEntry, TMDBMediaCache, UserList, UserListItem, WatchedEntry, WatchlistEntry
from userdata.serializers import (
    AbandonedEntrySerializer,
    DismissedRecommendationSerializer,
    MutedTitleSerializer,
    RatingEntrySerializer,
    RewatchSerializer,
    StreamingServiceSerializer,
    UserListItemSerializer,
    UserListSerializer,
    UserSerializer,
    WatchedEntrySerializer,
    WatchlistEntrySerializer,
)
from userdata.title_facts import FETCHER as MOVIE_FETCHER

REPO = Path(__file__).resolve().parents[3]
CONFTEST = REPO / "e2e" / "python" / "conftest.py"
# The TS e2e mocks `satisfies` these types, so they must match the API too.
DOMAIN_TS = REPO / "src" / "types" / "domain.ts"

TS_TYPE_SERIALIZERS = {
    "AuthUser": UserSerializer,
    "WatchlistEntryDTO": WatchlistEntrySerializer,
    "WatchedEntryDTO": WatchedEntrySerializer,
    "RatingEntryDTO": RatingEntrySerializer,
    "UserListItemDTO": UserListItemSerializer,
    "UserListDTO": UserListSerializer,
    "AbandonedEntryDTO": AbandonedEntrySerializer,
    "MutedTitleDTO": MutedTitleSerializer,
    "DismissedRecommendationDTO": DismissedRecommendationSerializer,
    "StreamingServiceDTO": StreamingServiceSerializer,
    "RewatchDTO": RewatchSerializer,
}

RECORD_SERIALIZERS = {
    "MOCK_USER": UserSerializer,
    "MOCK_WATCHLIST_ITEM": WatchlistEntrySerializer,
    "MOCK_WATCHED_ITEM": WatchedEntrySerializer,
    "MOCK_RATING": RatingEntrySerializer,
    "MOCK_LIST": UserListSerializer,
}


def _mocks():
    """Top-level `MOCK_X = {...}` assignments, evaluated as literals."""
    tree = ast.parse(CONFTEST.read_text(encoding="utf-8"))
    found = {}
    for node in tree.body:
        if isinstance(node, ast.Assign) and len(node.targets) == 1 and isinstance(node.targets[0], ast.Name):
            name = node.targets[0].id
            if name in RECORD_SERIALIZERS or name == "MOCK_STATS":
                try:
                    found[name] = ast.literal_eval(node.value)
                except ValueError as e:
                    raise AssertionError(f"{name} in {CONFTEST.name} must stay a plain literal: {e}") from None
    return found


def _ts_interfaces():
    """{interface name: field names} for the top-level interfaces in domain.ts.
    Field lines are `name: type;` or `name?: type;` (optional still counts)."""
    text = DOMAIN_TS.read_text(encoding="utf-8")
    found = {}
    for match in re.finditer(r"^export interface (\w+) \{\r?\n(.*?)^\}", text, re.M | re.S):
        found[match.group(1)] = set(re.findall(r"^\s+(\w+)\??\s*:", match.group(2), re.M))
    return found


def _answer_fields(serializer):
    """The fields a serializer sends back: write-only ones (the watchlist's
    `pinned`) are input only."""
    fields = serializer().fields
    return {name for name in serializer.Meta.fields if not fields[name].write_only}


class TSApiTypeTests(APITestCase):
    """The TS e2e mocks are checked against these types by `satisfies`; this
    keeps the types themselves equal to what the serializers send."""

    def test_api_types_have_the_serializer_fields(self):
        interfaces = _ts_interfaces()
        for name, serializer in TS_TYPE_SERIALIZERS.items():
            with self.subTest(type=name):
                self.assertIn(name, interfaces, f"{name} not found in {DOMAIN_TS.name}")
                expected = _answer_fields(serializer)
                actual = interfaces[name]
                self.assertEqual(
                    actual, expected,
                    f"{name}: missing {sorted(expected - actual)}, extra {sorted(actual - expected)}",
                )


    def test_watchlist_fact_types_match_real_answers(self):
        # Built by their views, not serializers (watchlist-releases, tonight-filters).
        user = User.objects.create_user(username="shapes", password="Xk9#mQ2vTz8p")
        self.client.force_authenticate(user=user)
        WatchlistEntry.objects.create(user=user, media_id=1, media_type="movie", title="T")
        MOVIE_FETCHER.save({1: {"name": "T", "poster_path": None, "cinema": {"US": "2026-12-20"}, "services": {}}})
        body = self.client.get("/api/watchlist/upcoming/", {"from": "2026-12-16", "to": "2026-12-23"}).json()
        interfaces = _ts_interfaces()
        self.assertEqual(interfaces["WatchlistUpcomingDTO"], set(body))
        self.assertEqual(interfaces["WatchlistUpcomingItemDTO"], set(body["items"][0]))
        facts = self.client.get("/api/watchlist/facts/").json()
        self.assertEqual(interfaces["WatchlistFactsDTO"], set(facts))
        self.assertEqual(interfaces["WatchlistFactDTO"], set(facts["items"][0]))

    def test_follow_suggestion_types_match_real_answers(self):
        # Built by their views, not serializers (follow-suggestions).
        user = User.objects.create_user(username="shapes", password="Xk9#mQ2vTz8p")
        self.client.force_authenticate(user=user)
        for media_id in (1, 2, 3):
            TMDBMediaCache.objects.create(media_id=media_id, media_type="movie", top_cast=[{"id": 9, "name": "N"}])
            WatchedEntry.objects.create(user=user, media_id=media_id, media_type="movie", title="T")
        interfaces = _ts_interfaces()
        suggestion = self.client.get("/api/follow-suggestions/").json()[0]
        self.assertEqual(interfaces["FollowSuggestionDTO"], set(suggestion))
        hidden = self.client.post("/api/follow-suggestions/hidden/", {"personId": 9}, format="json").json()
        self.assertEqual(interfaces["HiddenSuggestionDTO"], set(hidden))


class E2EMockShapeTests(APITestCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.mocks = _mocks()

    def test_every_checked_mock_is_present(self):
        self.assertEqual(set(self.mocks), set(RECORD_SERIALIZERS) | {"MOCK_STATS"})

    def test_record_mocks_have_the_serializer_fields(self):
        for name, serializer in RECORD_SERIALIZERS.items():
            with self.subTest(mock=name):
                expected = _answer_fields(serializer)
                actual = set(self.mocks[name])
                self.assertEqual(
                    actual, expected,
                    f"{name}: missing {sorted(expected - actual)}, extra {sorted(actual - expected)}",
                )

    @patch("userdata.stats_views.request_backfill")
    @patch("userdata.tmdb_client.cached_genre_names", return_value={18: "Drama"})
    def test_stats_mock_matches_a_real_stats_response(self, _names, _backfill):
        user = User.objects.create_user(username="shape", password="x")
        common = {"user": user, "media_id": 550, "media_type": "movie", "title": "Fight Club"}
        WatchedEntry.objects.create(
            **common, genre_ids=[18], original_language="en", release_year=1999,
            runtime_minutes=139, platform="Netflix",
        )
        RatingEntry.objects.create(**common, user_rating=9, review="Masterpiece.")
        WatchlistEntry.objects.create(**{**common, "media_id": 551})
        lst = UserList.objects.create(user=user, name="Favorites")
        UserListItem.objects.create(user_list=lst, media_id=550, media_type="movie", title="Fight Club")
        self.client.force_authenticate(user)
        real = self.client.get("/api/stats/").data
        mock = self.mocks["MOCK_STATS"]

        self.assertEqual(
            set(mock), set(real),
            f"MOCK_STATS: missing {sorted(set(real) - set(mock))}, extra {sorted(set(mock) - set(real))}",
        )
        # Nested rows: compare one row's keys wherever both sides have rows.
        for key, value in real.items():
            if isinstance(value, list) and value and mock[key]:
                with self.subTest(stats_key=key):
                    self.assertEqual(set(mock[key][0]), set(value[0]))
        # Month labels in the API's own format ("%b %Y"), which StatsPage parses.
        for row in real["monthlyActivity"] + mock["monthlyActivity"]:
            datetime.strptime(row["month"], "%b %Y")
