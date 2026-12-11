"""Show news for the bell (show-news-bell): each tracked show's latest aired and
next scheduled episode, from one TMDB `/tv/{id}` call, cached per show for
every user in the `show_status` alias.

Fetched and cached through a `DeadlineFetcher` (deadline_fetch.py), like
studio news."""
import logging
from datetime import datetime

import requests

from . import tmdb_client
from .deadline_fetch import DeadlineFetcher

logger = logging.getLogger(__name__)

SHOW_STATUS_TTL = 6 * 60 * 60
# Uncached shows one poll fetches at most.
SHOW_NEWS_MAX_FETCH = 20
# Tracked shows one poll considers: the most recently updated ones.
SHOW_NEWS_MAX_SHOWS = 500
NAME_MAX = 500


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


def _fetch_one(show_id):
    try:
        return _fetch_show(show_id)
    except (requests.RequestException, ValueError, TypeError, AttributeError) as e:
        if tmdb_client.is_not_found(e):
            # Settled: nothing to report, so it isn't refetched every poll.
            return {}
        logger.warning("Failed to fetch show %s (%s)", show_id, type(e).__name__)
        return None


_FETCHER = DeadlineFetcher(
    alias="show_status", key=_show_key, ttl=SHOW_STATUS_TTL, fetch_one=_fetch_one, label="Show news",
)
show_cache = _FETCHER.cache
_late_pending = _FETCHER.late_pending
_take_late_results = _FETCHER.take_late_results


def cached_shows(show_ids):
    """{show_id: facts} for the shows whose facts are cached. Cache only, no
    TMDB call. A show TMDB doesn't know is cached as {}."""
    return _FETCHER.cached(show_ids)


def fetch_shows(show_ids, deadline, max_fetch=None):
    """{show_id: facts}: cached ones, plus at most `max_fetch` (default
    SHOW_NEWS_MAX_FETCH) uncached ones fetched until `deadline`."""
    return _FETCHER.fetch(show_ids, deadline, SHOW_NEWS_MAX_FETCH if max_fetch is None else max_fetch)
