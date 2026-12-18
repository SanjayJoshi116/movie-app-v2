"""Reads of the watchlist's facts (watchlist_facts.py): the calendar's releases
from the watchlist, and what the Watchlist page's filters judge by. Unlike the
followed people's calendar part these requests may fetch, since nothing else is sure to have filled the cache."""
import time

from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle

from .serializers import WatchlistFactsQuerySerializer, WatchlistUpcomingQuerySerializer
from .social_views import parse_day
from .title_facts import digital_release
from .watchlist_facts import fetch_facts, watchlist_candidates

# Wall-clock cap on one request's TMDB fetches. Must stay well under gunicorn's
# --timeout (docker-entrypoint.sh); test_watchlist_facts pins it.
WATCHLIST_FACTS_BUDGET_SECONDS = 10
# A first use asks until a page of 500 is looked up, and each answer repeats the
# page: 60 keeps that under ten requests of a few seconds each.
WATCHLIST_FACTS_MAX_FETCH = 60
WATCHLIST_FACTS_MAX_TITLES = 500  # one page


class WatchlistUpcomingThrottle(UserRateThrottle):
    scope = "watchlist_upcoming"


class WatchlistFactsThrottle(UserRateThrottle):
    scope = "watchlist_facts"


def _candidates_with_facts(user, offset, *, services=False):
    """(entries, facts, how many of the entries have no facts yet, the next
    page's offset or None) for the page of the watchlist at `offset`."""
    rows = watchlist_candidates(user, WATCHLIST_FACTS_MAX_TITLES + 1, offset=offset)
    entries = rows[:WATCHLIST_FACTS_MAX_TITLES]
    after = offset + WATCHLIST_FACTS_MAX_TITLES if len(rows) > WATCHLIST_FACTS_MAX_TITLES else None
    facts = fetch_facts(
        entries, time.monotonic() + WATCHLIST_FACTS_BUDGET_SECONDS, WATCHLIST_FACTS_MAX_FETCH, services=services,
    )
    return entries, facts, len(entries) - len(facts), after


def _movie_release(facts, region, start, end):
    """The movie's first release in [start, end]: in cinemas or digitally."""
    days = []
    if (cinema := parse_day((facts.get("cinema") or {}).get(region))) is not None:
        days.append((cinema, {"kind": "cinema", "usDate": False}))
    if digital := digital_release(facts, region):
        days.append((digital[0], {"kind": "digital", "usDate": digital[1] != region}))
    inside = [(day, release) for day, release in days if start <= day <= end]
    return min(inside, key=lambda pair: pair[0], default=None)


def _show_release(facts, start, end):
    """The show's first episode in [start, end], by number only (spoilers).
    TMDB already calls an episode airing today the latest one."""
    for episode in (facts.get("last"), facts.get("next")):
        day = parse_day(episode[2]) if episode else None
        if day is not None and start <= day <= end:
            return day, {"kind": "episode", "usDate": False, "season": episode[0], "episode": episode[1]}
    return None


@api_view(["GET"])
@permission_classes([IsAuthenticated])
@throttle_classes([WatchlistUpcomingThrottle])
def watchlist_upcoming(request):
    """Unwatched watchlist titles with a release in [from, to] (the calendar's
    window, at most 31 days) in `region`, one release per title. `unchecked`
    counts the page's titles with no facts yet: asking again checks more. One
    page of the watchlist at a time, from `offset`; `next` names the following one."""
    query = WatchlistUpcomingQuerySerializer(data=request.query_params)
    query.is_valid(raise_exception=True)
    start, end, region, offset = (query.validated_data[k] for k in ("from", "to", "region", "offset"))
    entries, facts, unchecked, after = _candidates_with_facts(request.user, offset)
    items = []
    for entry in entries:
        f = facts.get((entry.media_id, entry.media_type))
        if not f:
            continue
        release = (
            _movie_release(f, region, start, end) if entry.media_type == "movie" else _show_release(f, start, end)
        )
        if release is None:
            continue
        day, what = release
        items.append({
            "id": entry.media_id, "type": entry.media_type, "title": f["name"], "posterPath": f["poster_path"],
            "voteAverage": entry.vote_average, "releaseDate": day.isoformat(), "season": None, "episode": None, **what,
        })
    items.sort(key=lambda i: (i["releaseDate"], i["title"]))
    return Response({"items": items, "unchecked": unchecked, "next": after})


@api_view(["GET"])
@permission_classes([IsAuthenticated])
@throttle_classes([WatchlistFactsThrottle])
def watchlist_facts(request):
    """Length (a show's: one episode), genres and the services of `region` for
    the user's unwatched watchlist titles (tonight-filters). Null or empty: not
    known. `services` is empty when the title is on none there. One page of
    the watchlist at a time, from `offset`: `next` is the following page's
    offset, null on the last. `unchecked` counts the page's titles with no facts
    yet, which are not in `items`."""
    query = WatchlistFactsQuerySerializer(data=request.query_params)
    query.is_valid(raise_exception=True)
    region, offset = query.validated_data["region"], query.validated_data["offset"]
    entries, facts, unchecked, after = _candidates_with_facts(request.user, offset, services=True)
    items = []
    for entry in entries:
        f = facts.get((entry.media_id, entry.media_type))
        if f is None:
            continue
        services = f.get("services")
        items.append({
            "id": entry.media_id, "type": entry.media_type, "minutes": f.get("minutes"),
            "genres": f.get("genres") or [], "services": None if services is None else services.get(region, []),
            # Settled facts of a title TMDB doesn't know (a 404): no filter can pass it.
            "gone": not f,
        })
    return Response({"items": items, "unchecked": unchecked, "next": after})
