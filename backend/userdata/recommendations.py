import logging
import math
import random
import threading
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import datetime, timedelta
from functools import cached_property, partial

import numpy as np
import requests
from django.contrib.auth.models import User
from django.core.cache import cache
from django.db import IntegrityError, connection, transaction
from django.db.models import Exists, OuterRef, Q
from django.db import Error as DBError
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from sklearn.cluster import KMeans
from sklearn.metrics.pairwise import cosine_similarity

from . import genre_families, tmdb_budget, tmdb_client
from .metadata_backfill import backfill_entries
from .social_views import is_talk_or_news
from .models import (
    CACHE_TTL_DAYS, LIKED_ABOVE, AbandonedEntry, DismissedRecommendation, RatingEntry, TMDBMediaCache,
    UserRecommendationCache, WatchedEntry,
    WatchlistEntry,
)

logger = logging.getLogger(__name__)

# One refresh fetches at most this many titles' details (missing first, then
# the oldest cached); the rest wait for later runs. A 50k-title import used to
# mean ~50k server-key TMDB calls in one refresh.
MAX_FILL_PER_RUN = 200
# Cached rows are looked up per media type in chunks of this many ids, not with
# one OR'd condition per watched title.
_LOOKUP_CHUNK = 1000
RECOMMENDATIONS_TTL_HOURS = 12
# Titles one section shows.
SECTION_LIMIT = 12
# rotate-rec-sections: after the 12 a section shows first (its head, the only
# titles it reserves), up to this many more candidates it already fetched (its
# tail), for "Show others" and to fill a dismissed card's place.
SECTION_RESERVE = 24
# watchlist-in-recs: "Because {title} is on your watchlist" for this many of
# the newest eligible watchlist titles, picked from a bounded read of the
# newest rows (a long run of rated watchlist titles doesn't scan the table).
WATCHLIST_SEEDS = 2
_WATCHLIST_SEED_SCAN = 50

# taste-discover-sections: discover queries in the user's own top genre.
# Hidden gems' vote window: well rated, little voted.
GEMS_PARAMS = {"vote_average.gte": 7.5, "vote_count.gte": 50, "vote_count.lte": 1500}
# "Under 100 minutes": a runtime window that leaves out shorts.
SHORT_MOVIE_PARAMS = {"with_runtime.gte": 60, "with_runtime.lte": 100}
# Blind spots need this many watched titles with a known year and language
# (a small or half-backfilled history would name false gaps), and show only
# with this many titles left after exclusions.
BLIND_SPOT_MIN_TITLES = 20
BLIND_SPOT_MIN_ITEMS = 6
BLIND_SPOT_FIRST_DECADE = 1960
# Widely produced languages, in the order a gap is picked. Static names: no
# /configuration/languages call for eight labels.
BLIND_SPOT_LANGUAGES = {
    "ko": "Korean", "ja": "Japanese", "fr": "French", "es": "Spanish",
    "it": "Italian", "hi": "Hindi", "de": "German", "zh": "Chinese",
}
# How long a refreshing_since stamp counts as "still running". Well above a
# normal refresh, so a killed process's stamp expires on its own.
REFRESH_STATUS_WINDOW = timedelta(minutes=10)
# After a refresh whose result was refused (TMDB failed), polls don't start
# another one for this long: every 3 s poll of the still-stale row used to
# start a full recompute, on every process. A data change still refreshes.
REFRESH_FAILURE_BACKOFF = 10 * 60

_computing_lock = threading.Lock()
_computing_users = set()  # user ids currently being (re)computed, in-process only
_rerun_users = set()  # in-flight user ids that got another trigger; get one follow-up run
_own_stamp = {}  # user id -> the refreshing_since this process last wrote for its running refresh
# At most this many refreshes compute at once per process. Each holds a DB
# connection for minutes plus 10 HTTP workers; the rest wait (holding no
# connection yet) and run after.
MAX_CONCURRENT_REFRESHES = 4
_refresh_slots = threading.BoundedSemaphore(MAX_CONCURRENT_REFRESHES)


class FetchHealth:
    """Whether any TMDB call failed during one compute, shared by its worker threads."""

    def __init__(self):
        self._lock = threading.Lock()
        self.failed = False

    def mark_failed(self):
        with self._lock:
            self.failed = True


def _spawn_refresh(user_id):
    try:
        threading.Thread(target=_refresh_thread, args=(user_id,), daemon=True).start()
    except RuntimeError:
        # Can't start a thread (exhaustion): release the slot and the stamp,
        # or the user reads "pending" for the life of the process. A queued
        # follow-up is dropped too, so this can't loop.
        logger.exception("Could not start a recommendations refresh for user %s", user_id)
        with _computing_lock:
            _rerun_users.discard(user_id)
        _finish_refresh(user_id)


def _refresh_thread(user_id):
    """Thread target. Waits for one of MAX_CONCURRENT_REFRESHES slots, runs the
    refresh (which releases the user's in-flight state), then closes the
    thread's own DB connection so it isn't leaked."""
    try:
        with _refresh_slots:
            _refresh_cache_by_id(user_id)
    finally:
        connection.close()


def _set_refreshing_since(user_id, value, *, only_if=None):
    """Record (or clear) the cross-process "refresh running" stamp. Best-effort:
    a DB error only costs an accurate status, never the refresh itself.
    With `only_if`, change it only while it still holds exactly that stamp."""
    qs = UserRecommendationCache.objects.filter(user_id=user_id)
    if only_if is not None:
        qs = qs.filter(refreshing_since=only_if)
    try:
        qs.update(refreshing_since=value)
    except DBError as e:
        logger.warning("Could not update refresh status for user %s: %s", user_id, e)


def _backoff_key(user_id):
    return f"rec_refresh_backoff:{user_id}"


def in_failure_backoff(user_id):
    """A refresh for user_id was refused within REFRESH_FAILURE_BACKOFF.
    Lives in `default` (shared by every process): a plain set with a timeout,
    never `incr`, so losing it in a cull only allows one early retry."""
    return cache.get(_backoff_key(user_id)) is not None


def request_refresh(user_id, *, rerun_if_running):
    """Schedule a background refresh for user_id, coalesced per user.

    At most one refresh runs per user at a time. If one is already running and
    rerun_if_running is set (the data changed, so its result will be stale),
    exactly one follow-up run is queued no matter how many triggers arrive.
    A data-change trigger (rerun_if_running) also ends a failure backoff.
    """
    if rerun_if_running:
        cache.delete(_backoff_key(user_id))
    with _computing_lock:
        if user_id in _computing_users:
            if rerun_if_running:
                _rerun_users.add(user_id)
            return
        _computing_users.add(user_id)
    # No-op without a row yet; the endpoints read "computing" from
    # _computing_users then.
    _stamp_refresh(user_id)
    _spawn_refresh(user_id)


def _stamp_refresh(user_id):
    """Stamp the row as refreshing, remembering the stamp so this run's finish
    clears only its own and never one another process wrote since."""
    stamp = timezone.now()
    with _computing_lock:
        _own_stamp[user_id] = stamp
    _set_refreshing_since(user_id, stamp)


def _start_refresh_if_needed(user):
    """Start a background refresh for user unless one is already running. Returns True if now computing."""
    request_refresh(user.id, rerun_if_running=False)
    return True


def _is_fresh(cached):
    return cached is not None and cached.cached_at >= timezone.now() - timedelta(days=CACHE_TTL_DAYS)


def _fetch_media_details(entry, health=None):
    """Worker-thread half of the cache fill: TMDB HTTP only, no DB. Returns
    the details, empty details when TMDB says the title doesn't exist (a
    settled answer, cached like any other), or None on failure."""
    try:
        return tmdb_client.get_details_with_cast(entry.media_id, entry.media_type)
    except (requests.RequestException, KeyError, TypeError, ValueError) as e:
        if tmdb_client.is_not_found(e):
            logger.info("TMDB has no %s %s; caching it as empty", entry.media_type, entry.media_id)
            return {"genre_ids": [], "top_cast": []}
        # The type only: the error's text carries the request URL (api_key).
        logger.warning("TMDB cache fetch failed for %s %s: %s", entry.media_type, entry.media_id, type(e).__name__)
        if health is not None:
            health.mark_failed()
        return None


def _store_media_cache(entry, details, cached):
    """Calling-thread half of the cache fill: upsert `details`, else keep `cached`.

    Never cache a failure: writing empty genres/cast here used to replace good
    data and hide the title for a whole CACHE_TTL_DAYS. With no details, keep
    any existing (even stale) row; with none, store nothing so the next run
    retries. A TMDB 404 is not a failure: it arrives as empty details and is
    stored, so the title isn't refetched every run.
    """
    if details is None:
        return cached
    try:
        cached, _ = TMDBMediaCache.objects.update_or_create(
            media_id=entry.media_id,
            media_type=entry.media_type,
            defaults={"genre_ids": details["genre_ids"], "top_cast": details["top_cast"]},
        )
    except IntegrityError:
        # Another process won the race — just read what it wrote
        cached = TMDBMediaCache.objects.filter(
            media_id=entry.media_id, media_type=entry.media_type
        ).first()
    return cached


def _ensure_cached(entry, prefetched=None):
    """Return a TMDBMediaCache row for entry, fetching from TMDB if stale/missing.

    Single-entry, single-thread version; loops use _fill_media_cache.
    `prefetched` is an optional {(media_id, media_type): row} dict built with a
    single bulk query, to avoid one DB lookup per entry when called from a loop.
    """
    if prefetched is not None:
        cached = prefetched.get((entry.media_id, entry.media_type))
    else:
        cached = TMDBMediaCache.objects.filter(
            media_id=entry.media_id, media_type=entry.media_type
        ).first()
    if _is_fresh(cached):
        return cached
    return _store_media_cache(entry, _fetch_media_details(entry), cached)


def _cached_rows(entries):
    """{(media_id, media_type): TMDBMediaCache row} for the entries that have one."""
    ids_by_type = {}
    for e in entries:
        ids_by_type.setdefault(e.media_type, set()).add(e.media_id)
    rows = {}
    for media_type, ids in ids_by_type.items():
        ids = sorted(ids)
        for i in range(0, len(ids), _LOOKUP_CHUNK):
            for row in TMDBMediaCache.objects.filter(media_type=media_type, media_id__in=ids[i:i + _LOOKUP_CHUNK]):
                rows[(row.media_id, row.media_type)] = row
    return rows


@dataclass(frozen=True)
class Seed:
    """A title recommendations are built from (taste-seed): a watched entry,
    or a title rated above 4 that was never marked watched."""
    media_id: int
    media_type: str
    title: str
    user_id: int
    seen_at: datetime
    watched: bool


def _liked(rating):
    return rating is None or rating > LIKED_ABOVE


@dataclass(frozen=True)
class _WatchlistSeed:
    media_id: int
    media_type: str
    title: str


class SeedData:
    """What both computes start from, loaded once per refresh: the seeds and
    their title-details rows, filled on first use under one cap and budget."""

    def __init__(self, user, health):
        self.seeds, self.ratings, self.watched = _seeds(user)
        # did-not-finish: shelf titles are never recommended (and seed nothing).
        abandoned = set(AbandonedEntry.objects.filter(user=user).values_list("media_id", "media_type"))
        seen_keys = (  # watched, rated (dropped rows included) or shelved
            {(w.media_id, w.media_type) for w in self.watched}
            | {(r.media_id, r.media_type) for r in self.ratings}
            | abandoned
        )
        # watchlist-in-recs: one read, newest first; every title takes no slot,
        # and the newest few not otherwise seen seed their own sections.
        watchlist = list(
            WatchlistEntry.objects.filter(user=user).order_by("-added_at", "-id")
            .values_list("media_id", "media_type", "title")
        )
        self.watchlist_seeds = [
            _WatchlistSeed(media_id, media_type, title)
            for media_id, media_type, title in watchlist[:_WATCHLIST_SEED_SCAN]
            if (media_id, media_type) not in seen_keys
        ][:WATCHLIST_SEEDS]
        # Every compute's candidate filter. dismiss-recommendations: "Don't
        # recommend" titles never come back either.
        self.excluded_keys = (
            seen_keys
            | {(media_id, media_type) for media_id, media_type, _ in watchlist}
            | set(DismissedRecommendation.objects.filter(user=user).values_list("media_id", "media_type"))
        )
        self.seeds = [s for s in self.seeds if (s.media_id, s.media_type) not in abandoned]
        self._health = health
        # Seeds left without title details once the rows are filled (never
        # cached, not fetched yet: the per-refresh cap, today's budget, or a
        # failed fetch). Stored with the result for the "more tomorrow" note
        # (tmdb-budget-notice); stays 0 when no compute read the rows.
        self.details_pending = 0

    @cached_property
    def rows(self):
        rows = _fill_media_cache(self.seeds, self._health) if self.seeds else {}
        self.details_pending = sum(1 for s in self.seeds if rows.get((s.media_id, s.media_type)) is None)
        return rows


def _seeds(user):
    """(seeds, ratings, watched) for a compute. One seed per watched entry,
    plus one per rating above 4 on a title that isn't watched; a title both
    watched and rated is a watched seed only. Unwatched titles rated 4 or
    below seed nothing."""
    watched = list(WatchedEntry.objects.filter(user=user))
    ratings = list(RatingEntry.objects.filter(user=user))
    watched_keys = {(w.media_id, w.media_type) for w in watched}
    seeds = [
        Seed(w.media_id, w.media_type, w.title, w.user_id, w.watched_at, True)
        for w in watched
    ]
    seeds += [
        Seed(r.media_id, r.media_type, r.title, r.user_id, r.rated_at, False)
        for r in ratings
        if r.user_rating > LIKED_ABOVE and (r.media_id, r.media_type) not in watched_keys
    ]
    return seeds, ratings, watched


def seed_count(user):
    """How many seeds a compute would start from (rec-seed-status): watched
    titles, plus titles rated above 4 that aren't watched and aren't on the
    Didn't finish shelf. Counted in the database, so an answer never loads the
    rows. Must equal len(SeedData(user, ...).seeds); a test pins it. A watched
    title is never on the shelf (a watched add deletes the shelf row)."""
    same_title = {"user": OuterRef("user"), "media_id": OuterRef("media_id"), "media_type": OuterRef("media_type")}
    rated_only = (
        RatingEntry.objects.filter(user=user, user_rating__gt=LIKED_ABOVE)
        .exclude(Exists(WatchedEntry.objects.filter(**same_title)))
        .exclude(Exists(AbandonedEntry.objects.filter(**same_title)))
    )
    return WatchedEntry.objects.filter(user=user).count() + rated_only.count()


def _fill_media_cache(entries, health=None):
    """{(media_id, media_type): TMDBMediaCache row or None} for entries.

    Fetches at most MAX_FILL_PER_RUN titles, within the user's daily title
    budget (tmdb_budget): never-cached titles first (newest first), then
    the oldest cached ones. A stale row that isn't refetched this run is still
    returned and used. Being capped is not a failure: only a failed fetch marks
    `health`.

    Pool workers only fetch from TMDB. Every DB read and write stays on the
    calling thread, so the workers never open (and leak) their own connections.
    """
    if not entries:
        return {}
    rows = _cached_rows(entries)
    missing, stale = [], []
    for e in entries:
        row = rows.get((e.media_id, e.media_type))
        if row is None:
            missing.append(e)
        elif not _is_fresh(row):
            stale.append(e)
    # Seeds come from two tables, so ties break on the title, not a pk.
    missing.sort(key=lambda e: (e.seen_at, e.media_type, e.media_id), reverse=True)
    stale.sort(key=lambda e: rows[(e.media_id, e.media_type)].cached_at)
    todo = (missing + stale)[:MAX_FILL_PER_RUN]
    todo = todo[:tmdb_budget.take(entries[0].user_id, len(todo))]
    if todo:
        with ThreadPoolExecutor(max_workers=10) as ex:
            fetched = list(ex.map(partial(_fetch_media_details, health=health), todo))
        for entry, details in zip(todo, fetched, strict=True):
            key = (entry.media_id, entry.media_type)
            rows[key] = _store_media_cache(entry, details, rows.get(key))
    return rows


def _interleave(a, b):
    result = []
    for i in range(max(len(a), len(b))):
        if i < len(a):
            result.append(a[i])
        if i < len(b):
            result.append(b[i])
    return result


def media_label(title, media_id):
    """A stored title for display: "Untitled (#id)" when blank, as a bulk
    import can store (the frontend's mediaLabel)."""
    return (title or "").strip() or f"Untitled (#{media_id})"


def _tmdb_item(r, media_type):
    return {
        "id": r.get("id"),
        "type": media_type,
        "title": r.get("title") or r.get("name", ""),
        "posterPath": r.get("poster_path"),
        "voteAverage": _number(r.get("vote_average")),
    }


def _first_family_for(media_type, ranked_families):
    """(family, with_genres) for the first family in `ranked_families` that
    `media_type` has, else (None, None): "the user's top genre this type has",
    computed one way for every taste-scoped discover query."""
    for family in ranked_families:
        genres = genre_families.with_genres(media_type, [family])
        if genres is not None:
            return family, genres
    return None, None


def _blind_spots(watched, this_year):
    """(decade, language code) the user has no watched title in, either None.
    Only titles with both a known year and a known language count, and only
    once there are BLIND_SPOT_MIN_TITLES of them. The decade is the most
    recent full one back to BLIND_SPOT_FIRST_DECADE; the language the first
    of BLIND_SPOT_LANGUAGES."""
    known = [
        w for w in watched
        if w.release_year and w.release_year > 0 and w.original_language and w.original_language != "??"
    ]
    if len(known) < BLIND_SPOT_MIN_TITLES:
        return None, None
    decades = {(w.release_year // 10) * 10 for w in known}
    last_full = (this_year // 10) * 10 - 10
    decade = next((d for d in range(last_full, BLIND_SPOT_FIRST_DECADE - 1, -10) if d not in decades), None)
    languages = {w.original_language for w in known}
    language = next((code for code in BLIND_SPOT_LANGUAGES if code not in languages), None)
    return decade, language


def _decade_params(media_type, decade):
    field = "primary_release_date" if media_type == "movie" else "first_air_date"
    return {f"{field}.gte": f"{decade}-01-01", f"{field}.lte": f"{decade + 9}-12-31"}


def _compute_for_you(user, health=None, data=None) -> list:
    """Compute for-you recommendation sections for a user. Returns list of sections.

    TMDB failures that can drop content are recorded on `health`. `data` is
    a SeedData, shared with _compute_personalized by compute_and_save.
    """
    health = health or FetchHealth()
    # Watched titles and titles rated above 4 without being watched (taste-seed).
    data = data or SeedData(user, health)
    seeds, ratings = data.seeds, data.ratings
    if not seeds:
        return []

    rating_map = {f"{r.media_type}-{r.media_id}": r.user_rating for r in ratings}

    # ── Cache: bulk-prefetch existing rows, then parallel fetch/refresh ──────
    cache_by_key = {
        f"{row.media_type}-{row.media_id}": row
        for row in data.rows.values() if row
    }

    # ── Build frequency maps ─────────────────────────────────────────────────
    genre_count = {}
    loved_genre_count = {}
    cast_count = {}

    cast_sample_keys = {
        f"{w.media_type}-{w.media_id}"
        for w in random.sample(seeds, min(20, len(seeds)))
    }

    sorted_seeds = sorted(
        seeds,
        key=lambda w: (-(rating_map.get(f"{w.media_type}-{w.media_id}", 0)), -w.seen_at.timestamp()),
    )

    for w in seeds:
        key = f"{w.media_type}-{w.media_id}"
        row = cache_by_key.get(key)
        if not row:
            continue
        user_rating = rating_map.get(key, 0)
        # Families, not raw ids: a movie's Action (28) and a show's Action &
        # Adventure (10759) are one taste (genre_families).
        for family in genre_families.families(row.genre_ids, w.media_type):
            genre_count[family] = genre_count.get(family, 0) + 1
            if user_rating >= 7:
                loved_genre_count[family] = loved_genre_count.get(family, 0) + 1
        if key in cast_sample_keys:
            for c in (row.top_cast or []):
                actor_id = c["id"]
                entry = cast_count.get(actor_id, {"name": c["name"], "count": 0})
                entry["count"] += 1
                cast_count[actor_id] = entry

    ranked_genres = sorted(genre_count, key=lambda g: -genre_count[g])
    top_genres = ranked_genres[:3]
    top_loved_genres = sorted(loved_genre_count, key=lambda g: -loved_genre_count[g])[:2]
    top_actors = sorted(cast_count.items(), key=lambda x: -x[1]["count"])[:3]

    # Seeds for "Because you watched/rated X". A title the user rated 4 or
    # below never seeds one; unrated watched titles stay eligible.
    def liked_enough(w):
        return _liked(rating_map.get(f"{w.media_type}-{w.media_id}"))

    by_rating = [w for w in sorted_seeds if liked_enough(w)][:3]
    by_recency_ids = {f"{w.media_type}-{w.media_id}" for w in by_rating}
    by_recency = [
        w for w in sorted(seeds, key=lambda w: -w.seen_at.timestamp())
        if f"{w.media_type}-{w.media_id}" not in by_recency_ids and liked_enough(w)
    ][:2]
    because_source = by_rating + by_recency

    # A rated or shelved title counts as seen even if it was never marked watched.
    watched_set = data.excluded_keys
    # Titles an earlier section shows. Only shown titles are reserved: one
    # that a section scanned but cut stays available to the next section.
    seen = set()

    def filter_new(items, limit=SECTION_LIMIT, min_items=1):
        # Head (the first `limit`, reserved for this section) plus a tail of up
        # to SECTION_RESERVE more that aren't reserved (rotate-rec-sections).
        # A section whose head would hold fewer than `min_items` is dropped and
        # reserves nothing.
        out = []
        keys = set()
        for item in items:
            k = (item["id"], item["type"])
            if k in watched_set or k in seen or k in keys:
                continue
            keys.add(k)
            out.append(item)
            if len(out) == limit + SECTION_RESERVE:
                break
        if len(out) < min_items:
            return []
        seen.update((i["id"], i["type"]) for i in out[:limit])
        return out

    def discover_items(media_type, genres, extra, fallback=False):
        # One taste-scoped discover call; a failure is an outage, as for
        # every other section. `fallback`: an answer with nothing in the
        # genre asks again without one (never after a failure).
        try:
            results = tmdb_client.discover(media_type, genres, extra=extra)
            if not results and fallback and genres is not None:
                results = tmdb_client.discover(media_type, None, extra=extra)
            return [_tmdb_item(r, media_type) for r in results]
        except (requests.RequestException, ValueError):
            health.mark_failed()
            return []

    # The user's top genre per type, shared by every taste-scoped query.
    top_family = {t: _first_family_for(t, ranked_genres) for t in ("movie", "tv")}

    sections = []

    genre_name_map = tmdb_client.cached_genre_names()

    def discover_mixed(family):
        # Each type gets its own ids for the family; a type without the genre
        # (Horror on TV) isn't asked at all.
        found = {"movie": [], "tv": []}
        for media_type in ("movie", "tv"):
            genres = genre_families.with_genres(media_type, [family])
            if genres is None:
                continue
            try:
                found[media_type] = [_tmdb_item(r, media_type) for r in tmdb_client.discover(media_type, genres)]
            except (requests.RequestException, ValueError):
                health.mark_failed()
        return _interleave(found["movie"], found["tv"])

    # ── 1. More like what you love ───────────────────────────────────────────
    if top_loved_genres:
        with ThreadPoolExecutor(max_workers=4) as ex:
            loved_results = list(ex.map(discover_mixed, top_loved_genres))
        loved_items = filter_new([item for sublist in loved_results for item in sublist])
        if loved_items:
            sections.append({"key": "loved", "label": "More like what you love", "items": loved_items})

    # ── 2. Trending This Week ─────────────────────────────────────────────────
    try:
        trending_data = tmdb_client._get("/trending/all/week")
        trending_items = filter_new([
            _tmdb_item(r, r.get("media_type"))
            for r in tmdb_client.result_list(trending_data, "results")
            if r.get("media_type") in ("movie", "tv")
        ])
        if trending_items:
            sections.append({"key": "trending", "label": "Trending This Week", "items": trending_items})
    except (requests.RequestException, ValueError):
        health.mark_failed()

    # ── 3. Genre sections ─────────────────────────────────────────────────────
    with ThreadPoolExecutor(max_workers=6) as ex:
        genre_results = list(ex.map(discover_mixed, top_genres))
    for family, items in zip(top_genres, genre_results, strict=False):
        filtered = filter_new(items)
        if filtered:
            genre_name = genre_families.family_name(family, genre_name_map)
            sections.append({
                "key": f"genre-{family}",
                "label": f"Based on your taste in {genre_name}",
                "items": filtered,
            })

    # ── 3b. Under 100 minutes, in the top genre movies have ───────────────────
    short_family, short_genres = top_family["movie"]
    if short_genres is not None:
        short_items = filter_new(discover_items("movie", short_genres, SHORT_MOVIE_PARAMS))
        if short_items:
            sections.append({
                "key": "short-movies",
                "label": f"Under 100 minutes: {genre_families.family_name(short_family, genre_name_map)}",
                "items": short_items,
            })

    # ── 4. Because you watched X ──────────────────────────────────────────────
    def fetch_similar(w):
        try:
            if w.media_type == "movie":
                data = tmdb_client._get(f"/movie/{w.media_id}/similar")
            else:
                data = tmdb_client._get(f"/tv/{w.media_id}/recommendations")
            return w, [_tmdb_item(r, w.media_type) for r in tmdb_client.result_list(data, "results")]
        except (requests.RequestException, ValueError) as e:
            # A title TMDB no longer has just yields no section.
            if not tmdb_client.is_not_found(e):
                health.mark_failed()
            return w, []

    # Watched/rated seeds and watchlist seeds fetch together; watched/rated
    # sections are filtered first, so they keep first claim on shared candidates.
    with ThreadPoolExecutor(max_workers=5) as ex:
        similar_results = list(ex.map(fetch_similar, [*because_source, *data.watchlist_seeds]))
    because_results = similar_results[:len(because_source)]
    watchlist_results = similar_results[len(because_source):]
    for w, items in because_results:
        filtered = filter_new(items)
        if filtered:
            sections.append({
                # Movie and TV ids overlap, so the type is part of the key.
                "key": f"because-{w.media_type}-{w.media_id}",
                "label": f"Because you {'watched' if w.watched else 'rated'} {media_label(w.title, w.media_id)}",
                "items": filtered,
            })

    # ── 4b. Because it's on your watchlist ───────────────────────────────────
    for w, items in watchlist_results:
        filtered = filter_new(items)
        if filtered:
            sections.append({
                "key": f"watchlist-{w.media_type}-{w.media_id}",
                "label": f"Because {media_label(w.title, w.media_id)} is on your watchlist",
                "items": filtered,
            })

    # ── 5. Hidden Gems, in the user's top genre each type has ────────────────
    def fetch_gems(media_type):
        # A niche genre with no gem at all: the same query without a genre.
        return discover_items(media_type, top_family[media_type][1], GEMS_PARAMS, fallback=True)

    with ThreadPoolExecutor(max_workers=2) as ex:
        gems_results = list(ex.map(fetch_gems, ["movie", "tv"]))
    gems_mov = filter_new(_interleave(*gems_results))
    if gems_mov:
        sections.append({"key": "hidden-gems", "label": "Hidden gems for you", "items": gems_mov})

    # ── 5b. Blind spots: a decade and a language never watched ───────────────
    decade, language = _blind_spots(data.watched, timezone.now().year)
    blind_specs = []  # (key, label, extra params for a media type)
    if decade is not None:
        blind_specs.append((f"blind-decade-{decade}", f"Nothing from the {decade}s yet",
                            lambda t: _decade_params(t, decade)))
    if language is not None:
        blind_specs.append((f"blind-lang-{language}",
                            f"You haven't watched anything in {BLIND_SPOT_LANGUAGES[language]}",
                            lambda t: {"with_original_language": language}))

    def fetch_blind(job):
        extra_for, media_type = job
        genres = top_family[media_type][1]
        return discover_items(media_type, genres, extra_for(media_type)) if genres is not None else []

    if blind_specs:
        jobs = [(extra_for, t) for _, _, extra_for in blind_specs for t in ("movie", "tv")]
        with ThreadPoolExecutor(max_workers=len(jobs)) as ex:
            results = iter(list(ex.map(fetch_blind, jobs)))
        for key, label, _ in blind_specs:
            movies, shows = next(results), next(results)  # jobs run movie, tv per spec
            items = filter_new(_interleave(movies, shows), min_items=BLIND_SPOT_MIN_ITEMS)
            if items:
                sections.append({"key": key, "label": label, "items": items})

    # ── 6. Because you like [Actor] ───────────────────────────────────────────
    def fetch_actor_credits(actor_tuple):
        actor_id, info = actor_tuple
        try:
            data = tmdb_client._get(f"/person/{actor_id}/combined_credits")
            items = [
                _tmdb_item(c, c.get("media_type"))
                for c in tmdb_client.result_list(data, "cast")
                if c.get("media_type") in ("movie", "tv") and _number(c.get("vote_average")) >= 6
                # Talk shows and news: the actor as themselves, not their work.
                and not is_talk_or_news(c)
            ]
            items.sort(key=lambda x: -x["voteAverage"])
            return actor_id, info["name"], items
        except (requests.RequestException, ValueError) as e:
            # Actor ids come from cached top_cast, so a merged or deleted
            # person keeps 404ing: that's no section, not an outage.
            if not tmdb_client.is_not_found(e):
                health.mark_failed()
            return actor_id, info["name"], []

    with ThreadPoolExecutor(max_workers=3) as ex:
        actor_results = list(ex.map(fetch_actor_credits, top_actors))
    for actor_id, name, items in actor_results:
        filtered = filter_new(items)
        if filtered:
            sections.append({
                "key": f"actor-{actor_id}",
                "label": f"Because you like {name}",
                "items": filtered,
            })

    return sections


def _number(value):
    """A finite number from a TMDB field, else 0: a null or string score in one
    discover result must not crash the whole compute."""
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        return 0
    return value


def _add_or_merge_section(sections, section, limit=SECTION_LIMIT):
    """Append `section`, or merge its items into an existing one with the same
    label. Two KMeans clusters can resolve to the same top genres, which used
    to show the same "Your Taste: …" row twice.

    Items are a head (the first `limit`, shown first) and a tail (up to
    SECTION_RESERVE more, rotate-rec-sections). A merge fills the existing head
    first, then the tail. Returns the items of `section` that landed in the
    head, so the caller reserves only those."""
    existing = next((s for s in sections if s["label"] == section["label"]), None)
    if existing is None:
        section = {**section, "items": section["items"][:limit + SECTION_RESERVE]}
        sections.append(section)
        return section["items"][:limit]
    head, tail = existing["items"][:limit], existing["items"][limit:]
    have = {(i["id"], i["type"]) for i in existing["items"]}
    new = [i for i in section["items"] if (i["id"], i["type"]) not in have]
    added = new[:max(limit - len(head), 0)]
    rest = new[len(added):]
    existing["items"] = (head + added + tail + rest)[:limit + SECTION_RESERVE]
    return added


def _genres_for(media_type, families):
    """`with_genres` for the families together, else for each family alone
    (top one first). Horror (movies only) + Reality (TV only) can't be asked
    as a pair of either type; this asks movies for Horror and TV for Reality."""
    for keys in (families, *([f] for f in families)):
        genres = genre_families.with_genres(media_type, keys)
        if genres is not None:
            return genres
    return None


def _compute_personalized(user, health=None, data=None) -> list:
    """Compute personalized recommendation sections for a user. Returns list of sections.

    TMDB failures that can drop content are recorded on `health`. `data` as
    in _compute_for_you.
    """
    health = health or FetchHealth()
    data = data or SeedData(user, health)
    seeds, ratings, watched = data.seeds, data.ratings, data.watched
    if len(seeds) < 3:
        return []

    rating_map = {f"{r.media_type}-{r.media_id}": r.user_rating for r in ratings}

    # --- Fill missing genres first (clustering needs them); updates entries in place ---
    # Titles left genre-less by a TMDB failure would skew the clusters, so the
    # result must not replace a good stored one (save_recommendations).
    if watched and not backfill_entries(watched):
        health.mark_failed()
    # Rated-but-unwatched seeds (taste-seed) have no genre column: theirs come
    # from the title-details cache (SeedData.rows).
    rated_only = [s for s in seeds if not s.watched]

    # --- Rows: titles with genres the user didn't dislike ---
    # A genre-less title is a zero vector that drags every centroid toward the
    # origin; a title rated 4 or below would still add positive weight to its
    # genres ("Your Taste: Horror" from horror rated 1-2). Neither is taste.
    usable = []
    for entry in watched:
        fams = genre_families.families(entry.genre_ids, entry.media_type)
        rating = rating_map.get(f"{entry.media_type}-{entry.media_id}")
        if fams and _liked(rating):
            usable.append((entry, fams, rating))
    for seed in rated_only:  # liked by construction
        row = data.rows.get((seed.media_id, seed.media_type))
        fams = genre_families.families(row.genre_ids, seed.media_type) if row else []
        if fams:
            usable.append((seed, fams, rating_map.get(f"{seed.media_type}-{seed.media_id}")))
    if len(usable) < 3:
        return []

    # --- Build genre vocabulary: families, so movie and TV ids line up ---
    all_families = sorted({f for _, fams, _ in usable for f in fams})
    genre_index = {f: i for i, f in enumerate(all_families)}
    n_genres = len(all_families)

    # --- Build rating-weighted feature matrix (N_items x N_genres) ---
    X = np.zeros((len(usable), n_genres))
    for i, (_, fams, rating) in enumerate(usable):
        weight = (rating if rating is not None else 5.0) / 10.0  # default 0.5 if unrated
        for f in fams:
            X[i, genre_index[f]] = weight

    # --- K-Means: k scales with the usable history ---
    k = max(2, min(4, len(usable) // 3))
    kmeans = KMeans(n_clusters=k, random_state=42, n_init=10)
    kmeans.fit(X)
    centroids = kmeans.cluster_centers_  # (k, n_genres)

    genre_name_map = tmdb_client.cached_genre_names()

    # Every watched, rated or shelved title is excluded, dropped rows included.
    watched_set = data.excluded_keys
    seen = set()
    sections = []

    for cluster_idx in range(k):
        centroid = centroids[cluster_idx]

        # Top 2 genres by centroid weight
        top_indices = np.argsort(centroid)[::-1][:2]
        top_families = [all_families[i] for i in top_indices if centroid[i] > 0]
        if not top_families:
            continue

        label = "Your Taste: " + " & ".join(
            genre_families.family_name(f, genre_name_map) for f in top_families
        )

        # Fetch candidates from TMDB Discover (movie + tv). Only the titles a
        # cluster shows are reserved (`seen`), so a later cluster sharing a
        # genre can still use the rest.
        candidates = []
        keys = set()
        for media_type in ("movie", "tv"):
            genres = _genres_for(media_type, top_families)
            if genres is None:
                continue
            try:
                results = tmdb_client.discover(media_type, genres)
            except (requests.RequestException, ValueError):
                health.mark_failed()
                results = []
            for r in results:
                mid = r.get("id")
                key = (mid, media_type)
                if key in watched_set or key in seen or key in keys:
                    continue
                keys.add(key)
                candidates.append({
                    "id": mid,
                    "type": media_type,
                    "title": r.get("title") or r.get("name", ""),
                    "posterPath": r.get("poster_path"),
                    "voteAverage": _number(r.get("vote_average")),
                    "popularity": _number(r.get("popularity")),
                    "families": genre_families.families(r.get("genre_ids", []), media_type),
                })

        if not candidates:
            continue

        # Score: 0.5 * genre_cosine_sim + 0.3 * norm_vote + 0.2 * (1 - norm_pop)
        max_pop = max((c["popularity"] for c in candidates), default=1) or 1
        scored = []
        for c in candidates:
            c_vec = np.zeros(n_genres)
            for f in c["families"]:
                if f in genre_index:
                    c_vec[genre_index[f]] = 1.0
            sim = (
                float(cosine_similarity(c_vec.reshape(1, -1), centroid.reshape(1, -1))[0][0])
                if c_vec.sum() > 0 and centroid.sum() > 0
                else 0.0
            )
            norm_vote = c["voteAverage"] / 10.0
            norm_pop = min(c["popularity"] / max_pop, 1.0)
            score = 0.5 * sim + 0.3 * norm_vote + 0.2 * (1.0 - norm_pop)
            scored.append((score, c))

        scored.sort(key=lambda x: x[0], reverse=True)
        items = [
            {k: v for k, v in c.items() if k != "families"}
            for _, c in scored[:SECTION_LIMIT + SECTION_RESERVE]
        ]
        shown = _add_or_merge_section(sections, {"key": f"cluster-{cluster_idx}", "label": label, "items": items})
        seen.update((i["id"], i["type"]) for i in shown)

    return sections


def _refresh_cache_by_id(user_id):
    """Background-thread target: load the user fresh, exit quietly if they're gone."""
    try:
        user = User.objects.filter(pk=user_id).first()
    except DBError as e:
        # Outside _refresh_cache's try/finally: without this, one DB blip leaves
        # user_id in _computing_users for the life of the process ("pending" forever).
        logger.warning("Rec cache refresh could not load user %s: %s", user_id, e)
        _finish_refresh(user_id)
        return
    if user is None:
        _finish_refresh(user_id)
        return
    _refresh_cache(user)


def _finish_refresh(user_id):
    """Release user_id's in-flight slot, or hand it to one queued follow-up run."""
    with _computing_lock:
        if user_id in _rerun_users:
            _rerun_users.discard(user_id)
            rerun = True  # stays in _computing_users for the follow-up
            own = None
        else:
            _computing_users.discard(user_id)
            rerun = False
            own = _own_stamp.pop(user_id, None)
    if rerun:
        # A fresh stamp, so a long chain of follow-ups can't age past
        # REFRESH_STATUS_WINDOW and read as a killed run.
        _stamp_refresh(user_id)
        _spawn_refresh(user_id)
    elif own is not None:
        # Exact match: a refresh another process started meanwhile overwrote
        # the stamp, and it keeps reporting "pending" until it finishes.
        _set_refreshing_since(user_id, None, only_if=own)


def _non_empty_sections(*section_lists):
    return sum(1 for sections in section_lists for s in (sections or []) if s.get("items"))


SAVED, KEPT_OUTAGE, SUPERSEDED = "saved", "kept_outage", "superseded"
# First key of save_recommendations' per-user advisory lock (pg's two-int form,
# second key the user id), so it can't collide with other advisory locks.
SAVE_LOCK_NAMESPACE = 7311


def save_recommendations(user, for_you, personalized, health, started=None, details_pending=0):
    """Store a computed result unless a TMDB outage made it lose content, or a
    compute that started later has already stored its own.

    When a TMDB call failed and the result has fewer non-empty sections than
    the stored row, or none at all, the stored row stays untouched (with no
    row, nothing is written) and a later refresh retries: KEPT_OUTAGE, which
    also starts the user's failure backoff, so every compute path (background
    refresh, startup warm-up) backs off alike.
    `details_pending` (seeds without title details) is written with the
    sections, so a kept row keeps the count that describes it.
    With `started` (when this compute began), a stored row from a compute that
    began later is kept (SUPERSEDED, not a failure): two processes can each
    refresh one user. A clean, current compute writes: SAVED.
    """
    with transaction.atomic():
        outcome = _save_locked(user, for_you, personalized, health, started, details_pending)
    if outcome == KEPT_OUTAGE:
        # Only an outage backs off; being superseded isn't a failure. Set
        # after the transaction, so the marker's DB-backed cache write
        # (production) isn't part of it, and the lock is already released.
        cache.set(_backoff_key(user.id), 1, REFRESH_FAILURE_BACKOFF)
    return outcome


def _save_locked(user, for_you, personalized, health, started, details_pending=0):
    # Serializes this user's saves even before a row exists to lock (a
    # first compute): row locks alone let two first saves both pass. Both
    # checks below read the row under it, so a save landing in between
    # can't be overwritten by an outage result.
    with connection.cursor() as cursor:
        cursor.execute("SELECT pg_advisory_xact_lock(%s, %s)", [SAVE_LOCK_NAMESPACE, user.id])
    stored = UserRecommendationCache.objects.select_for_update().filter(user=user).first()
    if health.failed:
        new_count = _non_empty_sections(for_you, personalized)
        old_count = _non_empty_sections(stored.for_you_json, stored.personalized_json) if stored else 0
        if new_count == 0 or new_count < old_count:
            logger.warning(
                "Rec cache refresh for user %s kept the previous result: TMDB failed (%s -> %s sections)",
                user.id, old_count, new_count,
            )
            return KEPT_OUTAGE
    if (
        started is not None and stored is not None
        and stored.source_started_at is not None and stored.source_started_at > started
    ):
        logger.info("Rec cache refresh for user %s superseded by a newer compute", user.id)
        return SUPERSEDED
    defaults = {"for_you_json": for_you, "personalized_json": personalized, "details_pending": details_pending}
    if started is not None:
        defaults["source_started_at"] = started
    UserRecommendationCache.objects.update_or_create(user=user, defaults=defaults)
    return SAVED


def compute_and_save(user):
    """Compute both recommendation types and store them through
    save_recommendations. Returns its outcome; raises like the computes do.
    Shared by the background refresh and the startup warm-up, so the two
    can't drift apart."""
    started = timezone.now()
    health = FetchHealth()
    data = SeedData(user, health)
    for_you = _compute_for_you(user, health, data)
    personalized = _compute_personalized(user, health, data)
    return save_recommendations(
        user, for_you, personalized, health, started=started, details_pending=data.details_pending,
    )


def claim_stale_refresh(user_id, live_for=REFRESH_STATUS_WINDOW):
    """Atomically mark user_id's stored result as refreshing, only while it's
    stale and no refresh holds a live stamp (any process). Returns the stamp
    to pass to release_refresh_claim, or None when there is no row, the row is
    fresh, a refresh is running, or the DB write failed (best-effort, like
    _set_refreshing_since). For a caller outside the request path (the startup
    warm-up), which can't see request_refresh's per-process coalescing.

    `live_for` bounds how long the claim reads as running if the caller dies
    without releasing it: the stamp is back-dated so it ages out of
    REFRESH_STATUS_WINDOW after that long."""
    now = timezone.now()
    stamp = now - REFRESH_STATUS_WINDOW + live_for
    try:
        claimed = (
            UserRecommendationCache.objects
            .filter(user_id=user_id, computed_at__lt=stale_before(now))
            .filter(Q(refreshing_since__isnull=True) | Q(refreshing_since__lte=_stamp_live_after(now)))
            .update(refreshing_since=stamp)
        )
    except DBError as e:
        logger.warning("Could not claim a refresh for user %s: %s", user_id, e)
        return None
    return stamp if claimed else None


def release_refresh_claim(user_id, stamp):
    """Clear claim_stale_refresh's stamp, unless another refresh has since
    written its own."""
    _set_refreshing_since(user_id, None, only_if=stamp)


def _refresh_cache(user):
    """Recompute both recommendation types and save to DB. Safe to run in background thread."""
    try:
        outcome = compute_and_save(user)
        if outcome == SAVED:
            logger.info("Recommendation cache refreshed for user %s", user.id)
    except Exception as e:
        # Broad on purpose: this spans TMDB I/O, numpy/sklearn computation,
        # and a DB write in one background thread with no caller to report
        # to — insulating the whole pipeline from any unexpected bug matters
        # more here than precise typing, since an uncaught exception would
        # just silently kill the thread with no visible error.
        logger.warning("Rec cache refresh failed for user %s: %s", user.id, e)
    finally:
        _finish_refresh(user.id)


def stale_before(now):
    """A stored result computed before this is stale."""
    return now - timedelta(hours=RECOMMENDATIONS_TTL_HOURS)


def _stamp_live_after(now):
    """A refreshing stamp newer than this marks a refresh still running."""
    return now - REFRESH_STATUS_WINDOW


def _is_stale(cache) -> bool:
    return cache.computed_at < stale_before(timezone.now())


def _is_refreshing(user_id, cache) -> bool:
    """A refresh is running in this process, or recently started on any process."""
    if user_id in _computing_users:
        return True
    since = cache.refreshing_since
    return since is not None and since > _stamp_live_after(timezone.now())


def _serve_sections(user, sections, before=(), after=()):
    """The stored sections as served. The one place serve-time rules go:

    - items on the user's watchlist now (watchlist-in-recs) or dismissed
      (dismiss-recommendations) are dropped, so either leaves at once without
      a refresh; so is a "Because X is on your watchlist" section whose X
      has left the watchlist;
    - no title is served twice on the page (rotate-rec-sections): `before`
      are the sections the page shows above these, `after` the ones below
      (For You shows personalized above it, so each endpoint passes the
      other group). A title any section shows first (its first SECTION_LIMIT
      after removal) stays out of every other section's tail, and of later
      sections altogether; a tail title goes to the first tail holding it;
    - sections these rules empty are dropped."""
    groups = (before, sections, after)
    ids = {item["id"] for group in groups for s in group for item in s.get("items", [])}
    seed_ids = {seed[1] for group in groups for s in group if (seed := _watchlist_seed_of(s))}
    on_watchlist = set()
    if ids or seed_ids:
        on_watchlist = set(
            WatchlistEntry.objects.filter(user=user, media_id__in=ids | seed_ids).values_list("media_id", "media_type")
        )
    hidden = set(on_watchlist)
    if ids:
        hidden |= set(
            DismissedRecommendation.objects.filter(user=user, media_id__in=ids).values_list("media_id", "media_type")
        )

    def key(item):
        return item["id"], item["type"]

    def visible(group):
        return [
            (s, [i for i in s.get("items", []) if key(i) not in hidden])
            for s in group
            if (seed := _watchlist_seed_of(s)) is None or (seed[1], seed[0]) in on_watchlist
        ]

    above, below, rest = visible(before), visible(sections), visible(after)
    heads = {key(i) for _, items in above + below + rest for i in items[:SECTION_LIMIT]}
    emitted = set()

    def dedupe(items):
        own_head = {key(i) for i in items[:SECTION_LIMIT]}
        out = [i for i in items if key(i) not in emitted and (key(i) in own_head or key(i) not in heads)]
        emitted.update(key(i) for i in out)
        return out

    for _, items in above:  # shown above: claims its titles, serves nothing here
        dedupe(items)
    served = []
    for s, items in below:
        out = dedupe(items)
        # Only a section emptied here is dropped; one stored empty stays as stored.
        if out or not s.get("items"):
            served.append({**s, "items": out})
    return served


def _watchlist_seed_of(section):
    """(media_type, media_id) a "Because X is on your watchlist" section was
    built from, read from its key (`watchlist-<type>-<id>`), else None."""
    parts = str(section.get("key", "")).split("-")
    if len(parts) == 3 and parts[0] == "watchlist" and parts[1] in ("movie", "tv") and parts[2].isdigit():
        return parts[1], int(parts[2])
    return None


def _recommendations_response(user, sections_of, before_of=lambda row: (), after_of=lambda row: ()):
    """Shared by both endpoints. A stale row starts a refresh, unless a recent
    one was refused (failure backoff): then the stored result is served as is.
    Every answer carries `seedCount`; with none, nothing is computed or served
    (rec-seed-status), so a row stored before a library clear never shows."""
    seeds = seed_count(user)
    if not seeds:
        return Response({"status": "ready", "sections": [], "seedCount": 0, **_NO_BUDGET_NOTE})
    cache_row = UserRecommendationCache.objects.filter(user=user).first()
    if cache_row:
        # Not while a refresh is marked running on any process: request_refresh
        # coalesces only within this one (two workers, or the startup warm-up,
        # would otherwise compute the same result twice). A stamp left by a
        # killed process ages out after REFRESH_STATUS_WINDOW.
        computing = _is_refreshing(user.id, cache_row)
        if _is_stale(cache_row) and not in_failure_backoff(user.id) and not computing:
            _start_refresh_if_needed(user)
            computing = user.id in _computing_users  # false if the thread couldn't start
        return Response({
            "status": "pending" if computing else "ready",
            "sections": _serve_sections(
                user, sections_of(cache_row), before=before_of(cache_row), after=after_of(cache_row),
            ),
            "seedCount": seeds,
            **_budget_note(user, cache_row.details_pending),
        })
    # No result yet. "pending" only while a refresh is really running; with
    # the failure backoff set, or a thread that couldn't start, nothing will
    # arrive soon, so say so instead of letting the page poll a minute.
    if not in_failure_backoff(user.id):
        _start_refresh_if_needed(user)
        # A refresh that already finished has saved a row: the next poll reads it.
        if user.id in _computing_users or UserRecommendationCache.objects.filter(user=user).exists():
            return Response({"status": "pending", "sections": [], "seedCount": seeds, **_NO_BUDGET_NOTE})
    return Response({"status": "unavailable", "sections": [], "seedCount": seeds, **_NO_BUDGET_NOTE})


_NO_BUDGET_NOTE = {"detailsPending": 0, "tmdbBudgetSpent": False}


def _budget_note(user, details_pending):
    """The "more tomorrow" note's two facts (tmdb-budget-notice); the budget
    row is read only when something is pending. No TMDB call."""
    if not details_pending:
        return _NO_BUDGET_NOTE
    return {
        "detailsPending": details_pending,
        "tmdbBudgetSpent": tmdb_budget.spent_today(user.id),
    }


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def recommendations_for_you(request):
    # The page shows the personalized sections above these.
    return _recommendations_response(
        request.user, lambda row: row.for_you_json, before_of=lambda row: row.personalized_json,
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def personalized_recommendations(request):
    # The page shows the For You sections below these.
    return _recommendations_response(
        request.user, lambda row: row.personalized_json, after_of=lambda row: row.for_you_json,
    )
