"""Facts about tracked and watchlist shows, for the bell's show news
(show-news-bell), Up Next (up-next) and the watchlist (watchlist_facts.py): each
show's latest aired and next scheduled episode, its seasons' sizes, genres,
episode length and services per region, from one TMDB `/tv/{id}` call, cached per
show for every user in the `show_status` alias.

Fetched and cached through a `DeadlineFetcher` (deadline_fetch.py), like
studio news."""
from datetime import datetime


from . import tmdb_client
from .deadline_fetch import DeadlineFetcher
from .models import EpisodeProgress, WatchedEntry
from .social_views import parse_day

SHOW_STATUS_TTL = 6 * 60 * 60
# Facts older than that still answer when TMDB can't: as long as the proxy
# keeps its copies (tmdb_proxy_views.STALE_KEEP_SECONDS).
SHOW_STATUS_KEEP = 7 * 24 * 60 * 60
# Uncached shows one request fetches at most.
SHOW_NEWS_MAX_FETCH = 20
# Tracked shows one request considers: the most recently updated ones.
SHOW_NEWS_MAX_SHOWS = 500
NAME_MAX = 500
# Seasons kept per show; the longest-running shows have under a hundred.
SEASONS_MAX = 200


def tracked_shows(user):
    """The user's EpisodeProgress rows, newest update first: the
    SHOW_NEWS_MAX_SHOWS most recently updated, watched shows left out (one
    query on those ids). Shared by the bell and Up Next."""
    rows = list(EpisodeProgress.objects.filter(user=user).order_by("-updated_at", "-id")[:SHOW_NEWS_MAX_SHOWS])
    if not rows:
        return []
    watched = set(WatchedEntry.objects.filter(
        user=user, media_type="tv", media_id__in=[r.show_id for r in rows],
    ).values_list("media_id", flat=True))
    return [r for r in rows if r.show_id not in watched]


def regular_episode(episode):
    """A facts episode as (season, episode, day), or None for a missing one or a
    special. Shared by the bell and Up Next."""
    if not episode or episode[0] < 1:
        return None
    day = parse_day(episode[2])
    return None if day is None else (episode[0], episode[1], day)


# Versioned, so a change to the cleaned shape is never read from an old entry.
def _show_key(show_id):
    return f"show:v5:{show_id}"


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


def _seasons(value):
    """[[number, episode_count], ...] of the regular seasons, malformed ones left out."""
    sizes = {}
    for season in value if isinstance(value, list) else []:
        if not isinstance(season, dict):
            continue
        number, count = season.get("season_number"), season.get("episode_count")
        if type(number) is int and type(count) is int and number >= 1 and count >= 0:
            sizes[number] = count
    return [[number, sizes[number]] for number in sorted(sizes)[-SEASONS_MAX:]]


def _fetch_show(show_id):
    """One show's facts from TMDB, cleaned to what its readers need. Raises on a
    failure, a body without a usable name included. HTTP only."""
    data = tmdb_client._get(f"/tv/{show_id}", {"append_to_response": "watch/providers"})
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
        "seasons": _seasons(data.get("seasons")),
        "genres": tmdb_client.genre_ids(data),
        "minutes": tmdb_client.episode_minutes(data),
        "services": tmdb_client.services_by_region(data),
    }


FETCHER = DeadlineFetcher(
    alias="show_status", key=_show_key, ttl=SHOW_STATUS_TTL, fetch_one=_fetch_show, label="Show news",
    not_found={},
    keep=SHOW_STATUS_KEEP,
    aside=("services",),
)
show_cache = FETCHER.cache
_late_pending = FETCHER.late_pending


def fetch_shows(show_ids, deadline, max_fetch=None):
    """{show_id: facts}: cached ones, plus at most `max_fetch` (default
    SHOW_NEWS_MAX_FETCH) uncached ones fetched until `deadline`, plus
    expired facts (SHOW_STATUS_KEEP) of shows not fetched."""
    return FETCHER.fetch(show_ids, deadline, SHOW_NEWS_MAX_FETCH if max_fetch is None else max_fetch)
