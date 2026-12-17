"""Facts about watchlist movies (watchlist-releases): first release, runtime,
genres and, per region, the cinema day, the digital day and the services that
stream it, from one TMDB `/movie/{id}` call, cached per movie for every user in
the `title_facts` alias. The raw answer is 80 to 100 kB, so only these are kept.

Fetched and cached through a `DeadlineFetcher` (deadline_fetch.py), like show
news. Shows' facts come from show_news.py; watchlist_facts.py joins the two."""
from . import tmdb_client
from .deadline_fetch import DeadlineFetcher
from .social_views import parse_day

TITLE_FACTS_TTL = 24 * 60 * 60
# Facts older than that still answer when TMDB can't, as long as shows' do.
TITLE_FACTS_KEEP = 7 * 24 * 60 * 60
TITLE_MAX = 500
FALLBACK_REGION = "US"
# TMDB's release types.
CINEMA_TYPES = (2, 3)  # limited, wide
DIGITAL_TYPE = 4
# Every type but a premiere (1): a festival showing years before the release
# would make the real digital release look like a re-release.
RELEASE_TYPES = (2, 3, 4, 5, 6)  # limited, wide, digital, physical, TV
# A digital date later than this after the first release is a re-release.
DIGITAL_MAX_DAYS = 731


# Versioned, so a change to the cleaned shape is never read from an old entry.
def _movie_key(movie_id):
    return f"movie:v2:{movie_id}"


def _release_days(data):
    """[(region, type, "YYYY-MM-DD")] of every usable entry of `release_dates`."""
    part = data.get("release_dates")
    regions = part.get("results") if isinstance(part, dict) else None
    days = []
    for entry in regions if isinstance(regions, list) else []:
        if not isinstance(entry, dict) or not isinstance(entry.get("iso_3166_1"), str):
            continue
        listed = entry.get("release_dates")
        for release in listed if isinstance(listed, list) else []:
            stamp = release.get("release_date") if isinstance(release, dict) else None
            # "2026-05-12T00:00:00.000Z": the day as TMDB lists it, not an instant.
            if isinstance(stamp, str) and parse_day(stamp[:10]) is not None:
                days.append((entry["iso_3166_1"], release.get("type"), stamp[:10]))
    return days


def _earliest(days, types):
    earliest = {}
    for region, kind, day in days:
        if kind in types and day < earliest.get(region, "9999"):
            earliest[region] = day
    return earliest


def _fetch_movie(movie_id):
    """One movie's facts from TMDB. Raises on a failure, a body without a usable
    title included. HTTP only."""
    data = tmdb_client._get(f"/movie/{movie_id}", {"append_to_response": "release_dates,watch/providers"})
    title = data.get("title")
    if not isinstance(title, str) or not title.strip():
        raise ValueError("TMDB movie answer has no title")
    poster, primary = data.get("poster_path"), data.get("release_date")
    days = _release_days(data)
    released = [day for _region, kind, day in days if kind in RELEASE_TYPES]
    if not released and isinstance(primary, str) and parse_day(primary) is not None:
        # TMDB lists no release but a premiere: its own release day is the best known.
        released.append(primary)
    return {
        "name": title.strip()[:TITLE_MAX],
        "poster_path": poster if isinstance(poster, str) else None,
        "first": min(released, default=None),
        "minutes": tmdb_client.watch_runtime(data, "movie") or None,
        "genres": tmdb_client.genre_ids(data),
        "cinema": _earliest(days, CINEMA_TYPES),
        "digital": _earliest(days, (DIGITAL_TYPE,)),
        "services": tmdb_client.services_by_region(data),
    }


FETCHER = DeadlineFetcher(
    alias="title_facts", key=_movie_key, ttl=TITLE_FACTS_TTL, fetch_one=_fetch_movie, label="Movie facts",
    not_found={},
    keep=TITLE_FACTS_KEEP,
)
movie_cache = FETCHER.cache
_late_pending = FETCHER.late_pending
_take_late_results = FETCHER.take_late_results


def digital_release(facts, region):
    """(day, region it is for) of a movie's digital release, or None: the
    earliest digital date of `region`, else the US one. One long after the
    movie's first release is an old film released again, not news."""
    digital = facts.get("digital") or {}
    source = region if region in digital else FALLBACK_REGION
    day, first = parse_day(digital.get(source)), parse_day(facts.get("first"))
    if day is None or (first is not None and (day - first).days > DIGITAL_MAX_DAYS):
        return None
    return day, source
