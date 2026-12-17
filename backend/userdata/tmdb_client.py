import logging
import math
import os
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from concurrent.futures import TimeoutError as FutureTimeout

import requests
from django.db import transaction
from django.conf import settings
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

logger = logging.getLogger(__name__)

# api.tmdb.org is TMDB's official alternate API host. Some network paths reset
# roughly half of TLS handshakes to api.themoviedb.org (SNI-based filtering)
# while the alternate name gets through far more reliably.
TMDB_BASE = f"https://{os.getenv('TMDB_API_HOST', 'api.tmdb.org')}/3"

# Static fallback so a failed /genre/{type}/list call never surfaces a raw
# genre id to the user (e.g. "Your Taste: 18 & 10749" instead of names).
# TMDB genre ids are stable/rarely change, so this only goes stale if TMDB
# adds a brand-new genre.
STATIC_GENRE_NAMES = {
    28: "Action", 12: "Adventure", 16: "Animation", 35: "Comedy", 80: "Crime",
    99: "Documentary", 18: "Drama", 10751: "Family", 14: "Fantasy",
    36: "History", 27: "Horror", 10402: "Music", 9648: "Mystery",
    10749: "Romance", 878: "Science Fiction", 10770: "TV Movie",
    53: "Thriller", 10752: "War", 37: "Western",
    10759: "Action & Adventure", 10762: "Kids", 10763: "News",
    10764: "Reality", 10765: "Sci-Fi & Fantasy", 10766: "Soap",
    10767: "Talk", 10768: "War & Politics",
}


# (connect, read) for every call. requests applies a scalar timeout to connect
# and to each read separately, so the old `timeout=10` meant ~20s per attempt.
TMDB_TIMEOUT = (3.05, 6)

# One session for every TMDB call (the proxy's and the backend's own): it pools
# connections instead of a fresh TLS handshake per call, and retries transient
# connection resets, which some network paths produce on a good share of
# handshakes. POST is retried on a read error too: a pooled connection TMDB
# already closed fails that way, and every write here is safe to resend (a
# rating POST sets a value, the DELETEs are idempotent, and create_session's
# request token is single use, so a resend can only fail). Background calls
# (recommendations, backfill) get the same retries with no deadline: a stall
# costs them more time, a reset no longer costs a refresh. A request-path
# call's wall-clock bound is its deadline (call_with_deadline), not these
# attempts: urllib3 tries the connect once per address DNS returns.
RETRY = Retry(
    total=2, connect=2, read=1, backoff_factor=0.5,
    allowed_methods=Retry.DEFAULT_ALLOWED_METHODS | {"POST"},
)
# Every thread that calls TMDB shares this pool: the proxy's, the deadline
# pool's and the followed-people pool's 16 each, plus background work. Smaller,
# and urllib3 discards the extra connections, which brings the per-call
# handshake back under load. (test_startup_warmup pins it at least the pools.)
SESSION_POOL_SIZE = 48
_session = requests.Session()
_session.mount("https://", HTTPAdapter(pool_connections=4, pool_maxsize=SESSION_POOL_SIZE, max_retries=RETRY))

# Wall-clock limit for one TMDB call made while a request waits (connect,
# token, rating sync). Per-attempt timeouts can't bound a call on their own:
# urllib3 tries the connect once per address DNS returns (api.tmdb.org has
# four), so the elapsed time depends on DNS. Endpoint budgets are calls x
# deadline, pinned under gunicorn's --timeout by the tests.
TMDB_CALL_DEADLINE = 10

# Only HTTP runs here (CLAUDE.md's worker-thread rule): an abandoned call can
# finish on its own after its deadline without touching the DB or the cache.
# Bounded, so an outage queues calls (which then fail at their deadline)
# instead of spawning threads without limit. Sized for gunicorn's 8 request
# threads per worker plus calls abandoned at their deadline still finishing
# (test_startup_warmup pins it against the entrypoint's --threads).
DEADLINE_POOL_SIZE = 16
_DEADLINE_POOL = ThreadPoolExecutor(max_workers=DEADLINE_POOL_SIZE, thread_name_prefix="tmdb-deadline")


class TMDBDeadlineExceeded(requests.Timeout):
    """A TMDB call ran past its wall-clock deadline. A requests.Timeout, so any
    `except requests.RequestException` already treats it as a failed call.
    `never_started`: it was still queued behind a full pool, so the wait was
    this server's, not TMDB's (the proxy's circuit breaker doesn't count it)."""

    never_started = False


def call_with_deadline(fn, deadline, *args, executor=None, **kwargs):
    """Run fn(*args, **kwargs) (a TMDB HTTP call) and give up after `deadline`
    seconds of elapsed time, every connect attempt and retry included. The
    proxy passes its own `executor`, so its abandoned calls can't fill the
    pool that rating sync, TMDB connect and Stats wait on."""
    future = (executor or _DEADLINE_POOL).submit(fn, *args, **kwargs)
    try:
        return future.result(timeout=deadline)
    except FutureTimeout:
        exc = TMDBDeadlineExceeded(f"TMDB call exceeded its {deadline}s deadline")
        exc.never_started = future.cancel()  # still queued: it never runs
        raise exc from None


def is_not_found(exc):
    """True when TMDB answered 404: the title or person doesn't exist (any
    more). That's a settled answer, not an outage, so callers store or return
    "nothing" for it instead of treating it as a failed fetch."""
    response = getattr(exc, "response", None)
    return isinstance(exc, requests.HTTPError) and response is not None and response.status_code == 404


# TMDB's own error codes, from the body's `status_code`. Both come with HTTP
# 401, so only the body tells a dead user session from a bad server key.
TMDB_SESSION_DENIED = 3  # "Authentication failed: You do not have permissions to access the service."
TMDB_INVALID_API_KEY = 7


def _refusal_code(exc):
    """TMDB's own `status_code` from an HTTP 401 answer, else None (an
    unreadable body included)."""
    response = getattr(exc, "response", None)
    if not isinstance(exc, requests.HTTPError) or response is None or response.status_code != 401:
        return None
    try:
        body = response.json()
    except ValueError:
        return None
    return body.get("status_code") if isinstance(body, dict) else None


def is_session_rejected(exc):
    """True when TMDB refused the user's session (401 with status_code 3).
    False for a refused server key (code 7), which must never touch a user's
    state, and for anything else, an unreadable body included."""
    return _refusal_code(exc) == TMDB_SESSION_DENIED


def is_key_refused(exc):
    """True when TMDB refused the server's API key (401 with status_code 7)."""
    return _refusal_code(exc) == TMDB_INVALID_API_KEY


def _request(method, path, params=None, json=None, timeout=TMDB_TIMEOUT):
    """One TMDB call through the shared session. Raises for an HTTP error, and
    ValueError for a body that isn't a JSON object (every TMDB v3 answer is
    one), so callers' existing ValueError handling covers a malformed reply."""
    p = {"api_key": settings.TMDB_API_KEY, **(params or {})}
    r = _session.request(method, f"{TMDB_BASE}{path}", params=p, json=json, timeout=timeout)
    r.raise_for_status()
    data = r.json()
    if not isinstance(data, dict):
        raise ValueError(f"TMDB answered {path} with a {type(data).__name__}, not an object")
    return data


def _get(path, params=None, timeout=TMDB_TIMEOUT):
    return _request("GET", path, params, timeout=timeout)


def discover(media_type, with_genres, page=1, extra=None):
    """Discover movies or TV by a prepared `with_genres` value (this media
    type's own ids, from genre_families.with_genres; None asks without a
    genre). `extra` params (a runtime window, a date range, a language, a vote
    window) override the defaults. Returns raw result list."""
    params = {
        "sort_by": "vote_average.desc",
        "vote_count.gte": 100 if media_type == "movie" else 50,
        "page": page,
    }
    if with_genres is not None:
        params["with_genres"] = with_genres
    params.update(extra or {})
    return result_list(_get(f"/discover/{media_type}", params), "results")


def finite_number(value):
    """A finite number from a TMDB field, else 0: a null or string score in one
    result must not crash the code reading it."""
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        return 0
    return value


def result_list(data, key):
    """`data[key]` as a list of TMDB records: only dict entries with an int
    `id`. A missing, null or non-list value gives `[]`, so one malformed answer
    empties its own caller's list instead of raising mid-compute."""
    items = data.get(key) if isinstance(data, dict) else None
    if not isinstance(items, list):
        return []
    return [r for r in items if isinstance(r, dict) and isinstance(r.get("id"), int)]


# A title's language or release year TMDB doesn't give (shared-title-metadata:
# the metadata backfill and the title-details cache store the same markers).
UNKNOWN_LANGUAGE = "??"
UNKNOWN_YEAR = -1
# What the release_year and original_language columns accept (db-check-constraints).
MAX_YEAR = 3000
MAX_LANGUAGE_LENGTH = 10
MAX_RUNTIME_MINUTES = 2_147_483_647  # the runtime_minutes columns are 32-bit


def _positive(value):
    # Halves round up, as Math.round does in watchRuntime.ts.
    number = finite_number(value)
    return math.floor(number + 0.5) if number > 0 else 0


def _usual_episode(data):
    """A show's `episode_run_time` (TMDB rarely lists one), 0 when unusable."""
    usual = data.get("episode_run_time")
    return _positive(usual[0]) if isinstance(usual, list) and usual else 0


def _latest_episode(data):
    """The length of a show's latest aired episode, 0 when unusable."""
    latest = data.get("last_episode_to_air")
    return _positive(latest.get("runtime")) if isinstance(latest, dict) else 0


def watch_runtime(data, media_type):
    """Minutes one watch of the title takes, 0 when TMDB gives nothing usable.
    A show is the whole series: episodes x episode length, the latest aired
    episode's when TMDB lists no `episode_run_time`.

    The same rule as `prefillRuntime` (src/utils/watchRuntime.ts), which
    prefills Mark as Watched: change both, and the cases in both tests.
    """
    if media_type == "movie":
        minutes = _positive(data.get("runtime"))
    else:
        per_episode = _usual_episode(data) or _latest_episode(data)
        minutes = _positive(data.get("number_of_episodes")) * per_episode
    return minutes if minutes <= MAX_RUNTIME_MINUTES else 0


def services_by_region(data):
    """{region: [provider ids]} of the services that stream the title, by
    subscription or free (with ads included), from an answer with
    `watch/providers` appended. A region with rentals and sales only has an empty
    list. None when the part is missing or malformed: unknown, not "nowhere"."""
    part = data.get("watch/providers")
    regions = part.get("results") if isinstance(part, dict) else None
    if not isinstance(regions, dict):
        return None
    services = {}
    for region, offers in regions.items():
        if not isinstance(offers, dict):
            continue
        ids = set()
        for kind in ("flatrate", "free", "ads"):
            listed = offers.get(kind)
            ids.update(
                p["provider_id"] for p in (listed if isinstance(listed, list) else [])
                if isinstance(p, dict) and type(p.get("provider_id")) is int
            )
        services[region] = sorted(ids)
    return services


def episode_minutes(data):
    """The length of a show's latest episode, else the one TMDB lists as usual
    (it rarely lists any). None when neither is usable."""
    return _latest_episode(data) or _usual_episode(data) or None


def genre_ids(data):
    """The ids of a /movie or /tv answer's genres; [] when the list is missing or malformed."""
    return [g["id"] for g in result_list(data, "genres")]


def parse_title_metadata(data, media_type):
    """{genre_ids, original_language, release_year, runtime_minutes} from a
    /movie or /tv answer.

    A null or malformed genre list gives no genres (rechecked later), never
    raises: an exception here would fail every refresh for this user.
    """
    date_str = data.get("release_date" if media_type == "movie" else "first_air_date")
    try:
        year = int(date_str[:4]) if isinstance(date_str, str) and len(date_str) >= 4 else UNKNOWN_YEAR
    except ValueError:
        year = UNKNOWN_YEAR
    if not 0 <= year <= MAX_YEAR:  # "-001-…" or "9999-…": the column refuses it
        year = UNKNOWN_YEAR
    language = data.get("original_language")
    return {
        "genre_ids": genre_ids(data),
        "original_language": (
            language[:MAX_LANGUAGE_LENGTH] if isinstance(language, str) and language else UNKNOWN_LANGUAGE
        ),
        "release_year": year,
        "runtime_minutes": watch_runtime(data, media_type),
    }


def _profile_path(value):
    """A TMDB image path ("/abc.jpg") or None: anything else is dropped."""
    return value if isinstance(value, str) and value.startswith("/") and len(value) <= 500 else None


def get_details_with_cast(media_id, media_type):
    """Return {genre_ids, original_language, release_year, runtime_minutes,
    top_cast} for a movie or TV show: one request serves both the metadata backfill and the
    title-details cache (shared-title-metadata)."""
    if media_type == "movie":
        data = _get(f"/movie/{media_id}", {"append_to_response": "credits"})
        credits = data.get("credits")
    else:
        data = _get(f"/tv/{media_id}", {"append_to_response": "aggregate_credits"})
        credits = data.get("aggregate_credits")
    # Read defensively: a malformed cast must never fail the title's metadata.
    cast = [
        # follow-suggestions: the photo path lets a suggestion show a face
        # without fetching the person; null when TMDB has none.
        {"id": c["id"], "name": c["name"], "profile_path": _profile_path(c.get("profile_path"))}
        for c in result_list(credits, "cast") if isinstance(c.get("name"), str) and c["name"]
    ][:3]
    return {**parse_title_metadata(data, media_type), "top_cast": cast}


# What a title details fetch can raise besides a 404 (cast entries are indexed directly).
DETAILS_ERRORS = (requests.RequestException, KeyError, TypeError, ValueError)


def fetch_title_details(media_id, media_type):
    """get_details_with_cast plus `not_found`: a TMDB 404 is an answer (empty
    details, unknown language and year, `not_found` True), stored like any
    other. Every other failure raises one of DETAILS_ERRORS. HTTP only, so
    safe in a worker thread."""
    try:
        details = get_details_with_cast(media_id, media_type)
    except requests.HTTPError as e:
        if not is_not_found(e):
            raise
        return {
            "genre_ids": [], "top_cast": [], "original_language": UNKNOWN_LANGUAGE,
            "release_year": UNKNOWN_YEAR, "runtime_minutes": 0, "not_found": True,
        }
    return {**details, "not_found": False}


def get_genre_names(media_type, timeout=TMDB_TIMEOUT, *, fallback=True):
    """Return {genre_id: name} map for movie or tv. Falls back to a static
    map on request failure so callers never get an empty result, unless
    `fallback` is off: then the failure is raised, for a caller that needs to
    know it got the static names (e.g. to cache them only briefly)."""
    try:
        data = _get(f"/genre/{media_type}/list", timeout=timeout)
        names = {
            g["id"]: g["name"]
            for g in data.get("genres") or []
            if isinstance(g, dict) and isinstance(g.get("id"), int) and g.get("name")
        }
        if not names:
            # A null, empty or all-malformed list: never hand back ids without names.
            raise ValueError(f"TMDB's {media_type} genre list had no usable entries")
        return names
    except (requests.RequestException, ValueError, KeyError, TypeError):
        if not fallback:
            raise
        return dict(STATIC_GENRE_NAMES)


# Genre names cached per process for Stats and recommendations. (connect,
# read) per attempt and a wall-clock deadline per call: per-attempt timeouts
# alone don't bound a call, because the connect is tried once per address DNS
# returns. A cold cache makes two calls back to back, so 2 *
# GENRE_LOOKUP_DEADLINE must stay well under gunicorn's --timeout
# (docker-entrypoint.sh); test_stats_genres pins the margin.
GENRE_LOOKUP_TIMEOUT = (3.05, 5)
GENRE_LOOKUP_DEADLINE = 8
GENRE_CACHE_TTL = 86400  # 24 hours
# After a failed lookup the built-in names are used, and TMDB is tried again
# after this long instead of after a full day.
GENRE_FALLBACK_TTL = 300
_genre_cache = {"names": {}, "ts": 0.0, "ttl": 0.0}
_genre_cache_lock = threading.Lock()


def _genre_cache_fresh():
    return bool(_genre_cache["names"]) and time.time() - _genre_cache["ts"] <= _genre_cache["ttl"]


def cached_genre_names():
    """{genre_id: name} for movie and TV together, looked up at most once per
    TTL per process. A failed lookup gives the built-in names, cached briefly."""
    if _genre_cache_fresh():
        return _genre_cache["names"]
    # One thread refreshes; while it waits on TMDB the others serve the stale
    # names instead of holding a request thread behind it. Only a cold cache
    # (no names at all) waits.
    if not _genre_cache_lock.acquire(blocking=not _genre_cache["names"]):
        return _genre_cache["names"]
    try:
        # Another thread may have filled it while this one waited.
        if _genre_cache_fresh():
            return _genre_cache["names"]

        def lookup(media_type):
            return call_with_deadline(
                get_genre_names, GENRE_LOOKUP_DEADLINE, media_type, GENRE_LOOKUP_TIMEOUT, fallback=False,
            )

        try:
            names, ttl = {**lookup("movie"), **lookup("tv")}, GENRE_CACHE_TTL
        except (requests.RequestException, ValueError, KeyError, TypeError) as e:
            logger.warning("Genre names lookup failed, using built-in names: %s", type(e).__name__)
            names, ttl = dict(STATIC_GENRE_NAMES), GENRE_FALLBACK_TTL
        _genre_cache.update(names=names, ts=time.time(), ttl=ttl)
        return names
    finally:
        _genre_cache_lock.release()


def clear_genre_cache():
    """Forget the cached genre names (tests)."""
    with _genre_cache_lock:
        _genre_cache.update(names={}, ts=0.0, ttl=0.0)


def _post(path, body=None, params=None):
    return _request("POST", path, params, json=body or {})


def _delete(path, params=None, json=None):
    return _request("DELETE", path, params, json=json)


def revoke_tmdb_session(user_id, session_id):
    """Ask TMDB to delete a session (best-effort). Returns whether it succeeded.

    A failure is logged by exception type only: str(e) carries the request
    URL with the api_key, and the session id is a credential too.
    """
    try:
        _delete("/authentication/session", json={"session_id": session_id})
        return True
    except (requests.RequestException, ValueError) as e:
        logger.warning("TMDB session revoke failed for user %s (%s)", user_id, type(e).__name__)
        return False


def revoke_in_background(user_id, session_id):
    """Revoke a TMDB session after the current transaction commits, on a daemon
    thread, so no request waits on TMDB for it. Callers change the local state
    first (store the new session, clear the old one, delete the account): a
    request killed partway can then never leave a revoked session stored. The
    thread only does HTTP, and revoke_tmdb_session logs failures by type."""
    transaction.on_commit(lambda: _start_background(revoke_tmdb_session, user_id, session_id))


def _start_background(target, *args):
    """A daemon thread for HTTP-only work (tests run it inline)."""
    thread = threading.Thread(target=target, args=args, daemon=True)
    thread.start()
    return thread


def get_request_token():
    """Request a new TMDB authentication token."""
    return _get("/authentication/token/new")


def create_session(request_token):
    """Exchange an approved request token for a session_id."""
    return _post("/authentication/session/new", {"request_token": request_token})


def get_account(session_id):
    """The TMDB account a session belongs to ({id, ...})."""
    return _get("/account", {"session_id": session_id})


# kind -> (TMDB path under /account/{id}/, media type of its entries)
ACCOUNT_LISTS = {
    "rated_movies": ("rated/movies", "movie"),
    "rated_tv": ("rated/tv", "tv"),
    "watchlist_movies": ("watchlist/movies", "movie"),
    "watchlist_tv": ("watchlist/tv", "tv"),
}


def get_account_list(account_id, kind, session_id, page):
    """One page (20 entries) of a connected account's ratings or watchlist."""
    path, _media_type = ACCOUNT_LISTS[kind]
    return _get(f"/account/{account_id}/{path}", {"session_id": session_id, "page": page})


def post_rating(media_type, media_id, session_id, value):
    """Post a rating (0.5-10) to TMDB for a movie or TV show."""
    return _post(
        f"/{media_type}/{media_id}/rating",
        {"value": value},
        {"session_id": session_id},
    )


def delete_rating(media_type, media_id, session_id):
    """Delete a rating from TMDB for a movie or TV show."""
    return _delete(
        f"/{media_type}/{media_id}/rating",
        {"session_id": session_id},
    )
