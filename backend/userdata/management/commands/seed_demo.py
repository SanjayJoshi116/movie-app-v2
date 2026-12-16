"""Create an account with a realistic, recent library (demo-seed).

    python manage.py seed_demo demo
    printf '%s\n' "$PASSWORD" | python manage.py seed_demo demo --password-stdin

For manual checks, screenshots and demos: every page that shows library data
has content. Titles come from the bundled `userdata/demo_library.json` (real
TMDB ids, generated once), so no TMDB call is made (the refresh the bulk
writes queue on commit is dropped and left to the server); dates are relative to
today, so the library is always the last two years. `--seed` fixes which
titles land where.

The account is created under registration's rules (userdata.management
.accounts, shared with create_account), and the library goes in through the
same bulk views a backup restore calls, so limits, bounds and hooks hold. All
of it runs in one transaction: a failure leaves no partly seeded account.
"""
import json
import random
from datetime import UTC, datetime, time, timedelta
from pathlib import Path
from types import SimpleNamespace
from zoneinfo import ZoneInfo

from django.contrib.auth.models import User
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone
from rest_framework.test import APIRequestFactory, force_authenticate

from userdata import (
    abandoned_views, lists_views, media_cache, ratings_views, social_views, watched_views, watchlist_views,
)
from userdata.management.accounts import USERNAME_TAKEN, add_password_stdin_argument, create_user, read_password

DATA_FILE = Path(__file__).resolve().parents[2] / "demo_library.json"
DEFAULT_SEED = 58
HISTORY_DAYS = 730

WATCHED = 150
RATED_SHARE = 0.85
RATED_UNWATCHED = 5
SHELF = 6
WATCHLIST = 25
PINNED = 3
CONTRARIAN = 6

# The device's own zone most of the time, a trip now and then.
ZONES = ["Europe/London"] * 8 + ["America/New_York", "Asia/Kolkata"]
# Names as TMDB's providers give them (Mark as Watched offers those); None = not recorded.
PLATFORMS = ["Netflix", "Amazon Prime Video", "Disney Plus", "Max", "Apple TV+", "Hulu", None, None]
EVENING_HOURS = [18, 19, 20, 20, 21, 21, 21, 22, 22, 23, 14, 16]
REVIEWS = [
    "Better on a second watch.",
    "The ending stayed with me for days.",
    "Gorgeous to look at, thin on story.",
    "Slow first act, worth sticking with.",
    "Not for me, but I see why people love it.",
    "Perfect Sunday-afternoon pick.",
    "The score does half the work.",
    "Overlong by twenty minutes.",
]


def load_data():
    with open(DATA_FILE, encoding="utf-8") as f:
        return json.load(f)


class Seeder:
    """Builds each collection's request body (the JSON a backup restore
    sends) and posts it to the bulk view as the new user."""

    def __init__(self, user, data, rng, now):
        self.user, self.data, self.rng, self.now = user, data, rng, now
        self.factory = APIRequestFactory()

    def post(self, view, path, body, **kwargs):
        request = self.factory.post(path, body, format="json")
        force_authenticate(request, user=self.user)
        response = view(request, **kwargs)
        if not 200 <= response.status_code < 300:
            raise CommandError(f"Account not created.\nSeeding {path} failed: {response.status_code} {response.data}")
        return response.data

    def past(self, max_days, min_days=0):
        """A random instant `min_days`..`max_days` ago, never in the future."""
        seconds = self.rng.randint(min_days * 86400, max_days * 86400)
        return self.now - timedelta(seconds=seconds + 600)

    def watch_time(self):
        """(UTC instant, zone): spread over the last two years, evenings and
        weekends more often, written in the zone it was watched in."""
        zone = self.rng.choice(ZONES)
        tz = ZoneInfo(zone)
        today = self.now.astimezone(tz).date()
        for _ in range(3):  # weekend bias: a weekday is redrawn up to twice
            day = today - timedelta(days=self.rng.randint(0, HISTORY_DAYS - 1))
            if day.weekday() >= 4 or self.rng.random() < 0.5:
                break
        local = datetime.combine(day, time(self.rng.choice(EVENING_HOURS), self.rng.randrange(0, 60, 5)), tz)
        instant = local.astimezone(UTC)
        if instant > self.now - timedelta(minutes=10):
            instant -= timedelta(days=1)
        return instant, zone

    @staticmethod
    def media(title):
        return {
            "mediaId": title["id"], "mediaType": title["type"], "title": title["title"],
            "posterPath": title["posterPath"], "voteAverage": title["voteAverage"],
        }

    def rating_for(self, title, contrarian):
        if contrarian:  # hot takes need a few strong disagreements
            score = 3.0 if title["voteAverage"] >= 6.5 else 9.0
        else:
            score = title["voteAverage"] + self.rng.gauss(0, 1.1)
        return min(10.0, max(0.5, round(score * 2) / 2))

    def run(self):
        rng, titles = self.rng, list(self.data["titles"])
        show_ids = {s["id"] for s in self.data["shows"]}
        # Tracked shows stay unwatched (show news covers only those): they go to the watchlist.
        shows = [t for t in titles if t["type"] == "tv" and t["id"] in show_ids]
        pool = [t for t in titles if not (t["type"] == "tv" and t["id"] in show_ids)]
        rng.shuffle(pool)
        watched = pool[:WATCHED]
        rest = pool[WATCHED:]
        rated_only, rest = rest[:RATED_UNWATCHED], rest[RATED_UNWATCHED:]
        shelf, rest = rest[:SHELF], rest[SHELF:]
        watchlist = shows + rest[:WATCHLIST - len(shows)]

        watched_entries, watched_at = [], {}
        for t in watched:
            instant, zone = self.watch_time()
            watched_at[(t["id"], t["type"])] = instant
            watched_entries.append({
                **self.media(t), "watchedAt": instant.isoformat(), "watchedTz": zone,
                "runtimeMinutes": t["runtime"], "platform": rng.choice(PLATFORMS),
            })
        self.post(watched_views.bulk_watched, "/api/watched/bulk/", {"entries": watched_entries})

        self.post(abandoned_views.bulk_abandoned, "/api/abandoned/bulk/", {"entries": [
            {**self.media(t), "abandonedAt": self.past(HISTORY_DAYS).isoformat()} for t in shelf
        ]})

        rated = [t for t in watched if rng.random() < RATED_SHARE]
        contrarian = {(t["id"], t["type"]) for t in rng.sample(rated, min(CONTRARIAN, len(rated)))}
        rating_entries = []
        for t in rated:
            key = (t["id"], t["type"])
            rated_at = min(watched_at[key] + timedelta(minutes=rng.randint(5, 600)), self.now - timedelta(minutes=1))
            rating_entries.append({
                "mediaId": t["id"], "mediaType": t["type"], "title": t["title"],
                "userRating": self.rating_for(t, key in contrarian),
                "review": rng.choice(REVIEWS) if rng.random() < 0.08 else "",
                "ratedAt": rated_at.isoformat(),
            })
        for t in rated_only:  # liked, so they seed recommendations ("Because you rated …")
            rating_entries.append({
                "mediaId": t["id"], "mediaType": t["type"], "title": t["title"],
                "userRating": float(rng.choice([7, 7.5, 8, 8.5, 9])), "review": "",
                "ratedAt": self.past(HISTORY_DAYS).isoformat(),
            })
        self.post(ratings_views.bulk_ratings, "/api/ratings/bulk/", {"entries": rating_entries})

        watchlist_entries = []
        for i, t in enumerate(watchlist):
            added = self.past(HISTORY_DAYS)
            entry = {**self.media(t), "addedAt": added.isoformat()}
            if i < PINNED:
                entry["pinnedAt"] = self.past((self.now - added).days, 0).isoformat()
            watchlist_entries.append(entry)
        self.post(watchlist_views.bulk_watchlist, "/api/watchlist/bulk/", {"entries": watchlist_entries})

        list_count = self.seed_lists(watched, watchlist, rating_entries)

        self.post(social_views.followed_people_bulk, "/api/followed-people/bulk/", {"entries": [
            {"personId": p["id"], "name": p["name"], "profilePath": p["profilePath"], "scope": p["scope"],
             "followedAt": self.past(HISTORY_DAYS).isoformat()}
            for p in self.data["people"]
        ]})

        progress = []
        for show in self.data["shows"]:
            season = rng.randint(1, len(show["seasons"]))
            progress.append({"showId": show["id"], "season": season,
                             "episode": rng.randint(1, show["seasons"][season - 1])})
        self.post(social_views.episode_progress_bulk, "/api/episode-progress/bulk/", {"entries": progress})

        return {"watched": len(watched_entries), "ratings": len(rating_entries),
                "watchlist": len(watchlist_entries), "shelf": len(shelf), "lists": list_count,
                "follows": len(self.data["people"]), "shows": len(progress)}

    def seed_lists(self, watched, watchlist, rating_entries):
        rng = self.rng
        score = {(r["mediaId"], r["mediaType"]): r["userRating"] for r in rating_entries}
        favourites = sorted(watched, key=lambda t: -score.get((t["id"], t["type"]), 0))[:12]
        east_asian = [t for t in watched if t["language"] in ("ja", "ko")][:12]
        lists = [
            ("Favourites", "The ones I keep recommending.", favourites),
            ("Weekend comfort watches", "", rng.sample(watched, 10)),
            ("To show friends", "Mixed bag for movie night.", rng.sample(watched, 5) + rng.sample(watchlist, 3)),
            ("Best of Korean & Japanese", "", east_asian),
        ]
        for name, description, items in lists:
            created = self.past(HISTORY_DAYS, 30)
            made = self.post(lists_views.lists_list, "/api/lists/", {
                "name": name, "description": description, "createdAt": created.isoformat(),
            })
            span = max(1, (self.now - created).days)
            self.post(lists_views.list_items_bulk, f"/api/lists/{made['id']}/items/bulk/", {"entries": [
                {**self.media(t), "addedAt": self.past(span).isoformat()} for t in items
            ]}, list_pk=made["id"])
        return len(lists)


def store_title_details(titles):
    """Shared title details from the bundled data (shared-title-metadata), so
    the metadata backfill copies genres, language, year and runtime without a
    TMDB call. A fresh row is kept as is."""
    entries = [SimpleNamespace(media_id=t["id"], media_type=t["type"]) for t in titles]
    rows = media_cache.cached_rows(entries)
    stored = 0
    for entry, t in zip(entries, titles, strict=True):
        if media_cache.is_fresh(rows.get((entry.media_id, entry.media_type))):
            continue
        media_cache.store_details(entry, {
            "genre_ids": t["genreIds"], "top_cast": t["topCast"], "original_language": t["language"],
            "release_year": t["year"], "runtime_minutes": t["runtime"] or 0, "not_found": False,
        }, None)
        stored += 1
    return stored


class Command(BaseCommand):
    stealth_options = ("stdin",)
    help = (
        "Create an account with a realistic two-year library from bundled data (no TMDB calls), "
        "for manual checks, screenshots and demos."
    )

    def add_arguments(self, parser):
        parser.add_argument("username")
        parser.add_argument("--email", default="", help="The account's email address (optional).")
        add_password_stdin_argument(parser)
        parser.add_argument(
            "--seed", type=int, default=DEFAULT_SEED,
            help="Which titles land where; the same seed gives the same library shape.",
        )

    def handle(self, *args, **options):
        # Checked before the prompt too, so nobody types a password for nothing
        # (create_user checks again, under the transaction).
        if User.objects.filter(username=options["username"]).exists():
            raise CommandError(USERNAME_TAKEN)
        password = read_password(options)
        data = load_data()
        rng = random.Random(options["seed"])
        with transaction.atomic():
            conn = transaction.get_connection()
            queued_before = len(conn.run_on_commit)
            user = create_user(options["username"], options["email"], password)
            # Before the library, so the server's first refresh and backfill
            # find the details already stored.
            store_title_details(data["titles"])
            counts = Seeder(user, data, rng, timezone.now()).run()
            # The bulk views queue a recommendations refresh on commit. In this
            # short-lived process it would call TMDB (discover), spend the new
            # account's budget and die with the command, or hold its exit open
            # on the TMDB pools. The server starts one on the first For You
            # visit, or the startup warm-up does. Nothing else is queued here.
            del conn.run_on_commit[queued_before:]
        self.stdout.write(self.style.SUCCESS(
            f"Created account {user.username}: {counts['watched']} watched, {counts['ratings']} ratings, "
            f"{counts['watchlist']} on the watchlist, {counts['shelf']} on Didn't finish, {counts['lists']} lists, "
            f"{counts['follows']} follows, {counts['shows']} shows in progress."
        ))
