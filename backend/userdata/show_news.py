"""Show news for the bell (show-news-bell): each tracked show's latest aired and
next scheduled episode, from one TMDB `/tv/{id}` call, cached per show for
every user in the `show_status` alias.

Fetches run on social_views.FOLLOWED_POOL (HTTP only, no DB or cache access in
the worker: the production cache is DB-backed), at most FETCHES_PER_CALL at once,
until the caller's absolute deadline; ones still running then are kept by their
done callback and cached by the next call on its request thread, like person
credits."""
import logging
import threading
import time
from collections import deque
from concurrent.futures import FIRST_COMPLETED, wait
from datetime import datetime

import requests
from django.core.cache import caches

from . import tmdb_client
from .social_views import FETCHES_PER_CALL, FOLLOWED_POOL

logger = logging.getLogger(__name__)

SHOW_STATUS_TTL = 6 * 60 * 60
# Uncached shows one poll fetches at most.
SHOW_NEWS_MAX_FETCH = 20
# Tracked shows one poll considers: the most recently updated ones.
SHOW_NEWS_MAX_SHOWS = 500
NAME_MAX = 500

MAX_LATE_RESULTS = 200
_late_results = {}
_late_lock = threading.Lock()
_late_pending = set()


def show_cache():
    return caches["show_status"]


# Versioned, so a change to the cleaned shape is never read from an old entry.
def _show_key(show_id):
    return f"show:v1:{show_id}"


def _episode(value):
    """[season, episode, "YYYY-MM-DD"] from a TMDB episode summary, or None."""
    if not isinstance(value, dict):
        return None
    season, episode, air_date = value.get("season_number"), value.get("episode_number"), value.get("air_date")
    if type(season) is not int or type(episode) is not int or not isinstance(air_date, str):
        return None
    if season < 0 or episode < 1:
        return None
    try:
        datetime.strptime(air_date, "%Y-%m-%d")
    except ValueError:
        return None
    return [season, episode, air_date]


def _fetch_show(show_id):
    """One show's facts from TMDB, cleaned to what the bell reads. Raises on a
    failure, a body without a usable name included. HTTP only."""
    data = tmdb_client._get(f"/tv/{show_id}")
    name = data.get("name") if isinstance(data, dict) else None
    if not isinstance(name, str) or not name.strip():
        raise ValueError("TMDB show answer has no name")
    poster = data.get("poster_path")
    status = data.get("status")
    return {
        "name": name.strip()[:NAME_MAX],
        "poster_path": poster if isinstance(poster, str) else None,
        "status": status if isinstance(status, str) else "",
        "last": _episode(data.get("last_episode_to_air")),
        "next": _episode(data.get("next_episode_to_air")),
    }


def cached_shows(show_ids):
    """{show_id: facts} for the shows whose facts are cached. Cache only, no
    TMDB call. A show TMDB doesn't know is cached as {}."""
    found = show_cache().get_many([_show_key(sid) for sid in show_ids])
    return {sid: found[_show_key(sid)] for sid in show_ids if _show_key(sid) in found}


def _keep_late(future):
    keep = not future.cancelled() and future.exception() is None
    show_id, facts = future.result() if keep else (None, None)
    with _late_lock:
        if facts is not None and len(_late_results) < MAX_LATE_RESULTS:
            _late_results[show_id] = facts
        _late_pending.discard(future)


def _take_late_results():
    with _late_lock:
        taken = dict(_late_results)
        _late_results.clear()
    return taken


def _store(store, by_show):
    if by_show:
        store.set_many({_show_key(sid): facts for sid, facts in by_show.items()}, SHOW_STATUS_TTL)


def _fetch_one(show_id):
    try:
        return show_id, _fetch_show(show_id)
    except (requests.RequestException, ValueError, TypeError, AttributeError) as e:
        if tmdb_client.is_not_found(e):
            # Settled: nothing to report, so it isn't refetched every poll.
            return show_id, {}
        logger.warning("Failed to fetch show %s (%s)", show_id, type(e).__name__)
        return show_id, None


def fetch_shows(show_ids, deadline, max_fetch=SHOW_NEWS_MAX_FETCH):
    """{show_id: facts} for `show_ids`: cached ones, plus at most `max_fetch`
    uncached ones fetched until `deadline` (time.monotonic()). Failures aren't
    cached (the next call retries); fetches still running at the deadline are
    cached by the next call."""
    store = show_cache()
    _store(store, _take_late_results())
    facts = cached_shows(show_ids)
    to_fetch = [sid for sid in dict.fromkeys(show_ids) if sid not in facts][:max_fetch]

    queued, running = deque(to_fetch), set()
    try:
        while queued or running:
            while queued and len(running) < FETCHES_PER_CALL and time.monotonic() < deadline:
                running.add(FOLLOWED_POOL.submit(_fetch_one, queued.popleft()))
            if not running:
                break  # out of time before anything else could start
            remaining = max(0.0, deadline - time.monotonic())
            done, running = wait(running, timeout=remaining, return_when=FIRST_COMPLETED)
            if not done:
                logger.warning("Show news ran out of time with %s of %s fetches unfinished",
                               len(running) + len(queued), len(to_fetch))
                break
            # On this thread: the production cache is DB-backed.
            arrived = {sid: f for sid, f in (fut.result() for fut in done) if f is not None}
            _store(store, arrived)
            facts.update(arrived)
    finally:
        for future in running:
            if not future.cancel():
                with _late_lock:
                    _late_pending.add(future)
                future.add_done_callback(_keep_late)
    return facts
