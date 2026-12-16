import hashlib
import json
import logging
import math
import re
import threading
import time
import zlib
from urllib.parse import urlencode

from concurrent.futures import ThreadPoolExecutor

import requests
from django.conf import settings
from django.core.cache import caches
from django.http import HttpResponse
from django.db import Error as DatabaseError
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle

# The backend's one TMDB session (pooled connections, transient-reset retries):
# a detail page fires ~6 proxy calls at once, which saw sporadic connection
# errors with a bare per-call requests.get().
from .tmdb_client import TMDB_BASE, TMDB_TIMEOUT, _session, call_with_deadline

logger = logging.getLogger(__name__)

# Time budget: the whole call runs under a wall-clock deadline
# (tmdb_client.call_with_deadline), because per-attempt timeouts can't bound it
# (urllib3 tries the connect once per address DNS returns). test_tmdb_proxy
# pins PROXY_DEADLINE_SECONDS under gunicorn's --timeout.
PROXY_DEADLINE_SECONDS = 20

# The proxy's own deadline pool: a call abandoned at its deadline keeps its
# thread until it ends, which while TMDB stalls can be well past the deadline.
# On the shared pool those would starve rating sync, TMDB connect and Stats.
# Sized for gunicorn's request threads (test_startup_warmup pins it).
PROXY_POOL_SIZE = 16
PROXY_POOL = ThreadPoolExecutor(max_workers=PROXY_POOL_SIZE, thread_name_prefix="tmdb-proxy")

# Plain TMDB paths only: letters, digits, _ and - between single slashes. The
# cache and credential checks read this string, while requests/urllib3 would
# turn a decoded "?" into the query and collapse ".." segments, so anything
# else could reach TMDB as something the checks never saw.
_TMDB_PATH = re.compile(r"[A-Za-z0-9_-]+(?:/[A-Za-z0-9_-]+)*")

# Response cache (the `tmdb` alias in settings.CACHES). TMDB data is public, so
# one user's response can serve another. Each entry is kept STALE_KEEP_SECONDS
# and is fresh for its path's lifetime (cache_ttl, by how often that kind of
# resource changes; anything not matched is a title/person/season detail).
# Past that it is refetched, and answered as X-Cache: STALE when the refetch
# fails (tmdb-outage-fallback). The backend's own expiry can't serve this:
# both cache backends delete an expired entry when it's read.
# Search pages are one-off queries: kept only while fresh, so they can't crowd
# the detail copies the fallback is for out of the bounded table. Other lists
# keep a fallback copy for a day (tmdb-outage-fallback).
STALE_KEEP_SECONDS = 7 * 24 * 60 * 60
LIST_KEEP_SECONDS = 24 * 60 * 60
LIST_TTL = 10 * 60
STATIC_TTL = 24 * 60 * 60
DETAIL_TTL = 6 * 60 * 60
_LIST_PATH = re.compile(
    r"^(?:(?:trending|discover|search)/"
    r"|(?:movie|tv|person)/(?:popular|now_playing|upcoming|top_rated|airing_today|on_the_air)$)"
)
_STATIC_PATH = re.compile(r"^(?:genre/|configuration|watch/providers/)")
_SEARCH_PATH = re.compile(r"^search/")
# Per-user TMDB data must never be cached or shared between users.
_CREDENTIAL_PARAMS = {"session_id", "guest_session_id"}
_UNCACHEABLE_PATH = re.compile(r"^(?:account|authentication)(?:/|$)")

# Movie/TV detail answers are trimmed to what the app shows before they're
# cached and returned: a popular title's appended body is ~290 kB, mostly cast,
# crew and images no page renders, and /api/ is served without gzip (BREACH).
# Readers: MovieDetails.tsx / TVShowDetails.tsx (cast slice(0, 15), backdrops
# slice(0, 10), movie directors from crew, TV creators from created_by) and
# MarkWatchedModal (runtime, watch/providers). A section that shows more cast,
# crew or images must raise these.
DETAIL_CAST_LIMIT = 15
DETAIL_BACKDROP_LIMIT = 10
# Keywords shown on the detail pages (company-keyword-pages); movie answers
# list them under "keywords", TV answers under "results".
DETAIL_KEYWORD_LIMIT = 20
_DETAIL_PATH = re.compile(r"^(?:movie|tv)/\d+$")


def cache_ttl(tmdb_path):
    if _LIST_PATH.match(tmdb_path):
        return LIST_TTL
    if _STATIC_PATH.match(tmdb_path):
        return STATIC_TTL
    return DETAIL_TTL


def keep_seconds(tmdb_path):
    """How long an entry is kept, fresh or as a fallback copy."""
    if _SEARCH_PATH.match(tmdb_path):
        return LIST_TTL
    if _LIST_PATH.match(tmdb_path):
        return LIST_KEEP_SECONDS
    return STALE_KEEP_SECONDS


def _cache_key(tmdb_path, params):
    """What goes upstream (minus the API key), with the params sorted so the
    same request in another order is the same entry."""
    raw = tmdb_path + "?" + urlencode(sorted(params))
    # v2: entries are (fetched_at, compressed JSON). A new prefix, so an older
    # image never reads one and this one never reads an old plain entry.
    return "tmdbproxy2:" + hashlib.sha256(raw.encode()).hexdigest()


# Per appended part, each list kept to its first N entries (0 drops it).
_DETAIL_TRIMS = {
    "images": {"backdrops": DETAIL_BACKDROP_LIMIT, "posters": 0, "logos": 0},
    "credits": {"cast": DETAIL_CAST_LIMIT},
    "aggregate_credits": {"cast": DETAIL_CAST_LIMIT, "crew": 0},
    "keywords": {"keywords": DETAIL_KEYWORD_LIMIT, "results": DETAIL_KEYWORD_LIMIT},
}


def trim_detail(tmdb_path, data):
    """A movie/TV detail answer with only the parts the app shows (see
    DETAIL_CAST_LIMIT). Returns a new dict; anything else comes back as is.
    A part or list that isn't the expected type is left as TMDB sent it."""
    if not _DETAIL_PATH.match(tmdb_path) or not isinstance(data, dict):
        return data
    data = dict(data)
    for name, limits in _DETAIL_TRIMS.items():
        part = data.get(name)
        if not isinstance(part, dict):
            continue
        part = data[name] = dict(part)
        for key, limit in limits.items():
            if isinstance(part.get(key), list):
                part[key] = part[key][:limit]
        # The movie page names only the director(s) from the crew.
        if name == "credits" and isinstance(part.get("crew"), list):
            part["crew"] = [c for c in part["crew"] if isinstance(c, dict) and c.get("job") == "Director"]
    return data


def _cacheable(tmdb_path, params):
    return not _UNCACHEABLE_PATH.match(tmdb_path) and not any(k in _CREDENTIAL_PARAMS for k, _ in params)


def _now():
    return time.time()


def _cache_get(key, tmdb_path):
    """(JSON bytes, age in seconds) of a saved answer, or None. Anything that
    isn't a readable entry is a miss. The bytes are served as they are: a hit
    is never parsed and rendered again."""
    try:
        entry = caches["tmdb"].get(key)
    except DatabaseError:
        # A cache-table problem must never fail the request; fetch upstream.
        logger.warning("tmdb proxy cache read failed", exc_info=True)
        return None
    try:
        fetched_at, blob = entry
        age = _now() - float(fetched_at)
        if age >= keep_seconds(tmdb_path):
            return None
        return zlib.decompress(blob), age
    except (TypeError, ValueError, zlib.error):
        return None


def _cache_set(key, data, tmdb_path):
    # Compressed: a trimmed detail answer is still 85-160 kB of JSON, which
    # compresses about 5x, and entries now live for days.
    blob = zlib.compress(json.dumps(data, separators=(",", ":")).encode(), 6)
    try:
        caches["tmdb"].set(key, (_now(), blob), keep_seconds(tmdb_path))
    except DatabaseError:
        logger.warning("tmdb proxy cache write failed", exc_info=True)


def _saved(saved, x_cache):
    return HttpResponse(saved[0], content_type="application/json", headers={"X-Cache": x_cache})


# Circuit breaker: in an outage each proxy call holds a request thread for up
# to PROXY_DEADLINE_SECONDS, and a page's stalled TMDB calls hold back the
# user's other calls on the browser's few connections. After BREAKER_THRESHOLD
# outage answers (transport error, timeout, 5xx) with no success between them,
# on at least BREAKER_MIN_PATHS different paths (so one title TMDB fails on,
# retried, can't pause TMDB for everyone), no call goes out for
# BREAKER_PAUSE_SECONDS; then one probe does. Per process, lock-guarded.
BREAKER_THRESHOLD = 5
BREAKER_MIN_PATHS = 3
BREAKER_PAUSE_SECONDS = 30
OUTAGE, ANSWERED, NEUTRAL = "outage", "answered", "neutral"


class _Breaker:
    def __init__(self, clock=time.monotonic):
        self._clock = clock
        self._lock = threading.Lock()
        self.reset()

    def reset(self):
        with self._lock:
            self._failures = 0
            self._paths = set()
            self._open = False
            self._open_until = 0.0
            self._probing = False

    def allow(self):
        """(wait, is_probe): wait is None when a call may go out, else the
        seconds until calls resume."""
        with self._lock:
            if not self._open:
                return None, False
            left = self._open_until - self._clock()
            if left > 0:
                return left, False
            if self._probing:
                return 1, False  # the probe decides; ask again shortly
            self._probing = True
            return None, True

    def record(self, outcome, is_probe, path=""):
        """OUTAGE counts (with its path); ANSWERED resets; NEUTRAL (404, 429, a
        refused key, a call that never left this server) leaves the count,
        except that a probe that didn't fail closes it."""
        with self._lock:
            if is_probe:
                self._probing = False
            if outcome == OUTAGE:
                self._failures += 1
                self._paths.add(path)
                opening = (
                    not self._open
                    and self._failures >= BREAKER_THRESHOLD
                    and len(self._paths) >= BREAKER_MIN_PATHS
                )
                if is_probe or opening:
                    self._open = True
                    self._open_until = self._clock() + BREAKER_PAUSE_SECONDS
            elif outcome == ANSWERED or is_probe:
                self._failures = 0
                self._paths = set()
                self._open = False
                self._open_until = 0.0


BREAKER = _Breaker()


_UNPARSED = object()
_FAILED = {"error": "TMDB request failed."}


def _classify(r):
    """(breaker outcome, parsed body or _UNPARSED, serve the saved copy?) for
    TMDB's answer, decided once. OUTAGE: a 5xx. A refused key, a rate limit or
    a body that isn't JSON doesn't count as an outage, but TMDB gave no usable
    answer, so a saved copy beats it. A 404 or other 4xx is TMDB's real answer."""
    try:
        data = r.json()
    except ValueError:
        data = _UNPARSED
    status = r.status_code
    outcome = OUTAGE if status >= 500 else ANSWERED if status < 400 else NEUTRAL
    use_saved = outcome == OUTAGE or status in (401, 403, 429) or data is _UNPARSED
    return outcome, data, use_saved


class TmdbProxyThrottle(UserRateThrottle):
    scope = "tmdb_proxy"


@api_view(["GET"])
@permission_classes([AllowAny])
@throttle_classes([TmdbProxyThrottle])
def tmdb_proxy(request, tmdb_path):
    if not _TMDB_PATH.fullmatch(tmdb_path):
        return Response({"error": "Invalid TMDB path."}, status=400)
    # .dict() kept only the last value of a repeated param; forward them all, in
    # order, and never let a client-supplied api_key through.
    params = [(k, v) for k, values in request.GET.lists() if k != "api_key" for v in values]
    # Throttling runs before this view, so a cache hit still counts.
    key = _cache_key(tmdb_path, params) if _cacheable(tmdb_path, params) else None
    saved = _cache_get(key, tmdb_path) if key else None
    if saved is not None and saved[1] < cache_ttl(tmdb_path):
        return _saved(saved, "HIT")
    wait, is_probe = BREAKER.allow()
    if wait is not None:
        if saved is not None:
            return _saved(saved, "STALE")
        return Response(
            {"error": "TMDB can't be reached right now.", "code": "tmdb_unavailable"},
            status=503,
            headers={"Retry-After": str(max(1, math.ceil(wait)))},
        )

    def fetch():
        return _session.get(
            f"{TMDB_BASE}/{tmdb_path}",
            params=[*params, ("api_key", settings.TMDB_API_KEY)],
            timeout=TMDB_TIMEOUT,
        )

    # Recorded in `finally`, so even an unexpected error ends a probe. Only a
    # failure to reach TMDB counts against it: an error of this server's own
    # (a call still queued at its deadline, a request requests won't build)
    # says nothing about TMDB.
    outcome, r = NEUTRAL, None
    try:
        # A deadline overrun is a requests.Timeout, so it lands here too.
        r = call_with_deadline(fetch, PROXY_DEADLINE_SECONDS, executor=PROXY_POOL)
        outcome, data, use_saved = _classify(r)
    except requests.RequestException as e:
        outcome = NEUTRAL if getattr(e, "never_started", False) else OUTAGE
        logger.exception("tmdb_proxy request failed for path %s", tmdb_path)
    except ValueError:
        logger.exception("tmdb_proxy could not build the request for path %s", tmdb_path)
    finally:
        BREAKER.record(outcome, is_probe, tmdb_path)
    if r is None:
        return _saved(saved, "STALE") if saved is not None else Response(_FAILED, status=502)
    if r.status_code in (401, 403):
        # TMDB refused the server's own key: a server fault, never the client's
        # sign-in (the frontend reads a 401 as its own token expiring).
        logger.warning("tmdb_proxy: TMDB refused the server key (%s) for path %s", r.status_code, tmdb_path)
    if use_saved and saved is not None:
        return _saved(saved, "STALE")
    if data is _UNPARSED:
        logger.warning("tmdb_proxy: TMDB answered %s with a body that isn't JSON for path %s", r.status_code, tmdb_path)
        return Response(_FAILED, status=502)
    if r.status_code in (401, 403):
        return Response(_FAILED, status=502)
    headers = {"X-Cache": "MISS" if key else "BYPASS"}
    retry_after = r.headers.get("Retry-After") if r.status_code == 429 else None
    if isinstance(retry_after, str):
        headers["Retry-After"] = retry_after  # so a client can wait out TMDB's limit
    # Only successes are kept: an error or a rate-limit answer is retried next
    # time. Trimmed before caching, so a cached answer is the same trimmed body.
    if r.status_code == 200:
        data = trim_detail(tmdb_path, data)
        if key:
            _cache_set(key, data, tmdb_path)
    return Response(data, status=r.status_code, headers=headers)
