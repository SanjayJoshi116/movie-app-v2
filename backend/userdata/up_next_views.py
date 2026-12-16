"""Up Next (up-next): for every show the user is in the middle of, whether
episodes are waiting, when the next one airs, or that progress stopped.

Reads the same cached facts as the bell's show news (show_news.py). Episodes
are named by number only, never by title (spoilers)."""
import time
from datetime import timedelta

from django.utils import timezone
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle

from .models import AbandonedEntry
from .show_news import SHOW_NEWS_MAX_SHOWS, fetch_shows, tracked_shows
from .social_views import parse_day
from .timezones import local_today

# Wall-clock cap on one request's TMDB fetches (at most SHOW_NEWS_MAX_FETCH
# uncached shows). Must stay well under gunicorn's --timeout; test_up_next pins it.
UP_NEXT_BUDGET_SECONDS = 10
# Behind, with both the progress and the latest episode at least this old.
STALLED_DAYS = 90
ENDED_STATUSES = ("Ended", "Canceled")

# CAUGHT_UP: on the latest aired episode, whether or not it has been watched.
# UNKNOWN: the facts don't place the user. UNCHECKED: no facts yet.
BEHIND, STALLED, CAUGHT_UP, UNKNOWN, UNCHECKED = "behind", "stalled", "caught_up", "unknown", "unchecked"


class UpNextThrottle(UserRateThrottle):
    scope = "up_next"


class UpNextQuerySerializer(serializers.Serializer):
    """How many shows to answer with: Home asks for six. Here, not in
    serializers.py, which show_news itself loads (through social_views)."""

    limit = serializers.IntegerField(min_value=1, max_value=SHOW_NEWS_MAX_SHOWS, default=SHOW_NEWS_MAX_SHOWS)


def _regular(episode):
    """A facts episode as (season, episode, day), or None for a missing one or a special."""
    if not episode or episode[0] < 1:
        return None
    day = parse_day(episode[2])
    return None if day is None else (episode[0], episode[1], day)


def episodes_after(tracked, last, seasons):
    """How many regular episodes come after `tracked` up to `last`, both
    (season, episode). None when they can't be counted: a season's size isn't
    known, or an episode's number is past its season's size. Some long shows
    number on across seasons (S22 E1155 in a season of 67), so such a number
    isn't a position in its season."""
    if last <= tracked:
        return 0
    (season, episode), (last_season, last_episode) = tracked, last
    sizes = dict(seasons)
    if season == last_season:
        size = sizes.get(season)
        # One number inside the season and one past it: different numberings.
        if size is not None and episode <= size < last_episode:
            return None
        return last_episode - episode
    if last_episode > sizes.get(last_season, 0):
        return None
    total = last_episode
    # A row tracked on a special has no regular season to finish.
    if season > 0:
        if episode > sizes.get(season, 0):
            return None
        total += sizes[season] - episode
    for number in range(season + 1, last_season):
        if number not in sizes:
            return None
        total += sizes[number]
    return total


def _earlier_season_waiting(tracked, last_season, seasons):
    """Whether a season before `last_season` has episodes after `tracked`."""
    season, episode = tracked
    return any(
        size > (episode if number == season else 0)
        for number, size in seasons if season <= number < last_season
    )


def show_status(row, facts, today, now):
    """{status, behind, next, ended} of one EpisodeProgress row. `facts` is
    None when they weren't fetched, {} for a show TMDB doesn't know. `today` is
    the device's day, `now` an instant."""
    if facts is None:
        return {"status": UNCHECKED, "behind": None, "next": None, "ended": False}
    ended = facts.get("status") in ENDED_STATUSES
    last, upcoming = _regular(facts.get("last")), _regular(facts.get("next"))
    if upcoming and upcoming[2] < today:
        # Saved facts a few hours old: it has aired since.
        last, upcoming = upcoming, None
    tracked = (row.season_number, row.episode_number)
    seasons = facts.get("seasons") or []
    if last is None:
        # Nothing aired yet, or the latest one is a special, which has no
        # place in the order.
        status, behind = UNKNOWN, None
    elif last[2] > today:
        # Aired by TMDB's day but not yet by the device's: it is the next one.
        # How many episodes before it share its date (a whole season can come
        # out at once) isn't known, so only earlier seasons surely wait.
        upcoming = last
        if episodes_after(tracked, last[:2], seasons) in (0, 1):
            status, behind = CAUGHT_UP, 0
        elif _earlier_season_waiting(tracked, last[0], seasons):
            status, behind = BEHIND, None
        else:
            status, behind = UNKNOWN, None
    elif last[:2] <= tracked:
        status, behind = CAUGHT_UP, 0
    elif now - row.updated_at >= timedelta(days=STALLED_DAYS) and (today - last[2]).days >= STALLED_DAYS:
        # Both: progress alone would call a show stalled when its new season
        # starts after a long wait.
        status, behind = STALLED, episodes_after(tracked, last[:2], seasons)
    else:
        status, behind = BEHIND, episodes_after(tracked, last[:2], seasons)
    return {
        "status": status,
        "behind": behind,
        "next": {"season": upcoming[0], "episode": upcoming[1], "date": upcoming[2].isoformat()} if upcoming else None,
        "ended": ended,
    }


def _shows_in_progress(user, limit):
    """Tracked shows, watched and shelved ones left out, newest update first."""
    rows = tracked_shows(user)
    shelved = set(AbandonedEntry.objects.filter(
        user=user, media_type="tv", media_id__in=[r.show_id for r in rows],
    ).values_list("media_id", flat=True))
    return [r for r in rows if r.show_id not in shelved][:limit]


@api_view(["GET"])
@permission_classes([IsAuthenticated])
@throttle_classes([UpNextThrottle])
def up_next(request):
    query = UpNextQuerySerializer(data=request.query_params)
    query.is_valid(raise_exception=True)
    rows = _shows_in_progress(request.user, query.validated_data["limit"])
    facts = fetch_shows([r.show_id for r in rows], time.monotonic() + UP_NEXT_BUDGET_SECONDS) if rows else {}
    today, now = local_today(request), timezone.now()
    items = []
    for row in rows:
        fetched = facts.get(row.show_id)
        known = fetched or {}
        items.append({
            "id": row.show_id,
            "title": known.get("name", ""),
            "posterPath": known.get("poster_path"),
            "season": row.season_number,
            "episode": row.episode_number,
            "updatedAt": row.updated_at,
            **show_status(row, fetched, today, now),
        })
    # Not fetched this time; a show TMDB doesn't know is settled, so asking
    # again wouldn't help it.
    pending = sum(1 for row in rows if row.show_id not in facts)
    return Response({"items": items, "pending": pending})
