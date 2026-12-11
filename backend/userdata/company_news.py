"""Studio news for the bell (follow-studios): each followed studio's movies and
TV shows released around now, from two TMDB discover calls (`with_companies`,
one per media type), cached per studio for every user in the `company_news`
alias. Fetched and cached through a `DeadlineFetcher` (deadline_fetch.py),
like show news."""
import logging
from datetime import UTC, datetime, timedelta

import requests

from . import tmdb_client
from .deadline_fetch import DeadlineFetcher
from .social_views import RECENT_FUTURE_DAYS, RECENT_PAST_DAYS, parse_day

logger = logging.getLogger(__name__)

COMPANY_NEWS_TTL = 6 * 60 * 60
# Uncached studios one poll fetches at most (two TMDB calls each).
COMPANY_NEWS_MAX_FETCH = 10
TITLE_MAX = 500

# Discover's date fields per media type.
_DATE_FIELD = {"movie": "primary_release_date", "tv": "first_air_date"}
_RESULT_DATE = {"movie": "release_date", "tv": "first_air_date"}
_RESULT_TITLE = {"movie": "title", "tv": "name"}


# Versioned, so a change to the cleaned shape is never read from an old entry.
def _company_key(company_id):
    return f"company:v1:{company_id}"


def _window():
    """The UTC-day window a fetch covers: the person summaries' margins, so
    every device's 30-day window read within the TTL is inside it."""
    today = datetime.now(UTC).date()
    start, end = today - timedelta(days=RECENT_PAST_DAYS), today + timedelta(days=RECENT_FUTURE_DAYS)
    return start.isoformat(), end.isoformat()


def _clean(result, media_type, start, end):
    """A discover result in the bell's shape, or None."""
    title = result.get(_RESULT_TITLE[media_type])
    day = result.get(_RESULT_DATE[media_type])
    if not isinstance(title, str) or not title.strip() or not isinstance(day, str) or parse_day(day) is None:
        return None
    if not start <= day <= end:
        return None
    poster = result.get("poster_path")
    return {
        "id": result["id"], "media_type": media_type, "title": title.strip()[:TITLE_MAX],
        "poster_path": poster if isinstance(poster, str) else None,
        "vote_average": tmdb_client.finite_number(result.get("vote_average")), "release_date": day,
    }


def _fetch_company(company_id):
    """A studio's releases in the window, most popular first per type. Raises on
    a failure. HTTP only."""
    start, end = _window()
    items = []
    for media_type, field in _DATE_FIELD.items():
        data = tmdb_client._get(f"/discover/{media_type}", {
            "with_companies": company_id, "sort_by": "popularity.desc", "page": 1,
            f"{field}.gte": start, f"{field}.lte": end,
        })
        if not isinstance(data.get("results"), list):
            raise ValueError("TMDB discover answer has no result list")
        for r in tmdb_client.result_list(data, "results"):
            item = _clean(r, media_type, start, end)
            if item is not None:
                items.append(item)
    return items


def _fetch_one(company_id):
    try:
        return _fetch_company(company_id)
    except (requests.RequestException, ValueError, TypeError, AttributeError, KeyError) as e:
        if tmdb_client.is_not_found(e):
            # Settled: nothing to report, so it isn't refetched every poll.
            return []
        logger.warning("Failed to fetch studio %s (%s)", company_id, type(e).__name__)
        return None


_FETCHER = DeadlineFetcher(
    alias="company_news", key=_company_key, ttl=COMPANY_NEWS_TTL, fetch_one=_fetch_one, label="Studio news",
)
company_cache = _FETCHER.cache
_late_pending = _FETCHER.late_pending
_take_late_results = _FETCHER.take_late_results


def cached_companies(company_ids):
    """{company_id: items} for the studios whose releases are cached. Cache
    only, no TMDB call."""
    return _FETCHER.cached(company_ids)


def fetch_companies(company_ids, deadline, max_fetch=None):
    """{company_id: items}: cached ones, plus at most `max_fetch` (default
    COMPANY_NEWS_MAX_FETCH) uncached ones fetched until `deadline`."""
    return _FETCHER.fetch(company_ids, deadline, COMPANY_NEWS_MAX_FETCH if max_fetch is None else max_fetch)
