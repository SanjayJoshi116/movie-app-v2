import time
from datetime import timedelta

from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle

from . import library_limits
from .bulk_import import bulk_import, timestamp_or_now
from .company_news import COMPANY_NEWS_MAX_FETCH, FETCHER as COMPANY_FETCHER, cached_companies
from .deadline_fetch import fetch_groups, read_cached
from .models import (
    MEDIA_TYPES, FollowedCompany, FollowedPerson, MutedTitle, NotificationCheckpoint,
)
from .pagination import DefaultPagination
from .serializers import BulkMutedTitleSerializer, MarkSeenSerializer, MutedTitleSerializer, request_region
from .show_news import FETCHER as SHOW_FETCHER, SHOW_NEWS_MAX_FETCH, regular_episode, tracked_shows
from .social_views import (
    _fetch_followed_people_credits, cached_recent_credits, credit_date, credit_ids, credit_item, credits_in_scope,
    muted_keys, parse_day, person_name, watched_keys_for,
)
from .timezones import local_today, request_tz
from .title_facts import digital_release
from .watchlist_facts import fact_keys, facts_by_title, watchlist_candidates

NEW_RELEASE_WINDOW_DAYS = 30
MAX_ITEMS = 30
# One poll fetches at most this many uncached people, so a huge cold follow
# list is covered over ceil(n / 40) polls instead of in one request.
NOTIFICATIONS_MAX_FETCH = 40
# Wall-clock cap on one poll's TMDB fetches, person credits, then show news,
# studio news (follow-studios) and watchlist titles in one loop, sharing one
# deadline. Must stay well under gunicorn's --timeout
# (docker-entrypoint.sh); test_notifications pins the margin.
NOTIFICATIONS_BUDGET_SECONDS = 15
# Notifications remembered by mark-seen (a 30-day window holds far fewer).
MAX_SEEN_ITEMS = 500
# Watchlist titles one poll considers, and how many without facts it fetches.
WATCHLIST_MAX_TITLES = 200
WATCHLIST_MAX_FETCH = 10


class NotificationsThrottle(UserRateThrottle):
    scope = "notifications"


# Releases one followed studio adds to the bell at most (newest first).
STUDIO_ITEMS_MAX = 3
# Upcoming seasons the bell shows at most (the soonest). They are dated in the
# future, so newest first they would push what is already out past MAX_ITEMS.
SEASON_ITEMS_MAX = 5


def _seen_keys(seen_items):
    """The (id, type) keys a checkpoint stores, in order, ignoring malformed entries."""
    return [tuple(k) for k in seen_items or [] if isinstance(k, list) and len(k) == 2]


def _window_items(results, today, watched, limit=MAX_ITEMS):
    """[(item, key)] for the credits dated in the notification window, newest
    first, one per (id, media_type), watched titles left out, at most `limit`
    (None: all). Each follow counts only the credits its scope covers; a title
    out of one follow's scope can still come from another's. Shared by the poll
    and mark-seen, so what mark-seen records is what a poll shows."""
    cutoff = today - timedelta(days=NEW_RELEASE_WINDOW_DAYS)
    items = []
    seen_ids = set()
    for fp, cast in results:
        for c in credits_in_scope(cast, fp.scope):
            release_date = credit_date(c)
            if release_date is None or release_date > today or release_date < cutoff:
                continue
            key = (c["id"], c["media_type"])
            if key in seen_ids or key in watched:
                continue
            seen_ids.add(key)
            items.append(({
                "kind": "release",
                **credit_item(c, fp.scope),
                "releaseDate": release_date.isoformat(),
                # No person id in the item for the client to fall back on.
                "personName": person_name(fp),
            }, key))
    items.sort(key=lambda pair: pair[0]["releaseDate"], reverse=True)
    return items if limit is None else items[:limit]


def _title_base(media_id, media_type, facts):
    """The fields every show-news and watchlist item shares."""
    return {"id": media_id, "type": media_type, "title": facts["name"], "posterPath": facts["poster_path"],
            "personName": "", "role": ""}


def _season_item(show_id, facts, today):
    """(item, key) when the show's next episode is a season's first, dated
    today or later, else None. Specials (season 0) aren't a season start."""
    upcoming = regular_episode(facts.get("next"))
    if upcoming is None or upcoming[1] != 1 or upcoming[2] < today:
        return None
    season, _episode, starts = upcoming
    return ({
        **_title_base(show_id, "tv", facts), "kind": "season", "releaseDate": starts.isoformat(), "season": season,
    }, (show_id, f"tv:season:{season}"))


def _show_items(rows, facts, today):
    """[(item, key)] of show news: a new-episode item when the latest aired
    episode is past the user's progress and aired in the window, a season item
    when the next episode is a season's first, dated today or later. Episodes
    are named by number only (spoilers); specials are left out, as on Up Next. Keys carry a string second slot, so
    they never collide with a release's (id, "tv")."""
    cutoff = today - timedelta(days=NEW_RELEASE_WINDOW_DAYS)
    items = []
    for row in rows:
        f = facts.get(row.show_id)
        if not f:
            continue
        base = _title_base(row.show_id, "tv", f)
        last = regular_episode(f.get("last"))
        if last and last[:2] > (row.season_number, row.episode_number) and cutoff <= last[2] <= today:
            season, episode, aired = last
            item = {**base, "kind": "episode", "releaseDate": aired.isoformat(), "season": season, "episode": episode}
            items.append((item, (row.show_id, f"tv:ep:{season}:{episode}")))
        starting = _season_item(row.show_id, f, today)
        if starting is not None:
            items.append(starting)
    return items


def _watchlist_entries(user):
    """The watchlist titles that can be news, in the order their facts are fetched."""
    return watchlist_candidates(user, WATCHLIST_MAX_TITLES, unmuted=True)


def _watchlist_items(entries, facts, region, today, tz):
    """[(item, key)] of watchlist news (watchlist-releases): a movie's digital
    release in the window, unless the movie was added after it, and a show's
    season start. The digital key names the region the date is for, so the
    region's own date, when TMDB gets one after the US date was shown, is news."""
    cutoff = today - timedelta(days=NEW_RELEASE_WINDOW_DAYS)
    items = []
    for entry in entries:
        f = facts.get((entry.media_id, entry.media_type))
        if not f:
            continue
        if entry.media_type == "tv":
            season = _season_item(entry.media_id, f, today)
            if season is not None:
                items.append(season)
            continue
        release = digital_release(f, region)
        if release is None:
            continue
        day, source = release
        if cutoff <= day <= today and day >= entry.added_at.astimezone(tz).date():
            items.append(({
                **_title_base(entry.media_id, "movie", f), "kind": "digital", "releaseDate": day.isoformat(),
                "usDate": source != region,
            }, (entry.media_id, f"movie:digital:{source}")))
    return items


def _hidden_keys(user, ids):
    """Watched and muted keys among `ids`: two queries on those ids only."""
    ids = set(ids)
    return watched_keys_for(user, ids) | muted_keys(user, ids)


def _studios(user):
    return list(FollowedCompany.objects.filter(user=user).order_by("-followed_at", "-id"))


def _studio_ids(news):
    return {item["id"] for items in news.values() for item in items}


def _studio_items(studios, news, today, hidden, taken, per_studio=STUDIO_ITEMS_MAX):
    """[(item, key)] of followed studios' releases in the window (follow-studios),
    one per title, each studio's newest `per_studio` (None: all), so one big
    studio can't push everything else out of the bell: a title already in
    `taken` (shown for a person, who adds a role) or hidden is left out. Keys
    are a release's (id, media_type), so a title seen through a person is seen
    for the studio too."""
    cutoff = today - timedelta(days=NEW_RELEASE_WINDOW_DAYS)
    items = []
    for fc in studios:
        mine, mine_keys = [], set()
        for it in news.get(fc.company_id, []):
            day = parse_day(it.get("release_date"))
            if day is None or day > today or day < cutoff:
                continue
            key = (it["id"], it["media_type"])
            if key in hidden or key in taken or key in mine_keys:
                continue
            mine_keys.add(key)
            mine.append(({
                "kind": "release", "id": it["id"], "type": it["media_type"], "title": it["title"],
                "posterPath": it["poster_path"], "voteAverage": it["vote_average"], "role": "",
                "releaseDate": day.isoformat(), "personName": "", "studioName": fc.name,
            }, key))
        mine.sort(key=lambda pair: pair[0]["releaseDate"], reverse=True)
        for pair in mine if per_studio is None else mine[:per_studio]:
            taken.add(pair[1])
            items.append(pair)
    return items


def _all_items(results, today, hidden, show_rows, facts, studios, news, watchlist, limit=MAX_ITEMS):
    """Release items, show news, studio news and the `watchlist` items together, newest first, at
    most `limit`. `hidden`: watched and muted keys; a muted show has no show
    news either. A tracked show's season start is its watchlist item too: shown once.
    Only the SEASON_ITEMS_MAX soonest season starts are kept."""
    show_rows = [r for r in show_rows if (r.show_id, "tv") not in hidden]
    releases = _window_items(results, today, hidden, limit=None)
    taken = {key for _item, key in releases}
    items = releases + _show_items(show_rows, facts, today) + _studio_items(studios, news, today, hidden, taken)
    keys = {key for _item, key in items}
    items += [pair for pair in watchlist if pair[1] not in keys]
    seasons = sorted((pair for pair in items if pair[0]["kind"] == "season"),
                     key=lambda pair: (pair[0]["releaseDate"], pair[1]))
    later = {key for _item, key in seasons[SEASON_ITEMS_MAX:]}
    items = [pair for pair in items if pair[1] not in later]
    items.sort(key=lambda pair: pair[0]["releaseDate"], reverse=True)
    return items if limit is None else items[:limit]


@api_view(["GET"])
@permission_classes([IsAuthenticated])
@throttle_classes([NotificationsThrottle])
def new_release_notifications(request):
    region = request_region(request)
    # A first poll starts with an empty seen set: everything shown is new.
    checkpoint, _ = NotificationCheckpoint.objects.get_or_create(
        user=request.user, defaults={"last_seen_at": timezone.now(), "seen_items": []}
    )

    # One deadline for the whole poll: people first, show news in what's left,
    # so the poll's time bound doesn't grow with tracked shows.
    deadline = time.monotonic() + NOTIFICATIONS_BUDGET_SECONDS
    # Each person's recent summary, not their full credit list: a poll's load
    # grows with recent releases, not with how many credits people have.
    results = _fetch_followed_people_credits(
        request.user, max_fetch=NOTIFICATIONS_MAX_FETCH, budget_seconds=NOTIFICATIONS_BUDGET_SECONDS,
        summary_only=True, deadline=deadline,
    )
    show_rows = tracked_shows(request.user)
    hidden = _hidden_keys(request.user, credit_ids(results) | {r.show_id for r in show_rows})
    # No TMDB fetches for muted shows' news.
    show_rows = [r for r in show_rows if (r.show_id, "tv") not in hidden]
    studios = _studios(request.user)
    entries = _watchlist_entries(request.user)
    # One loop in what's left of the deadline: shows first, then studios, then the watchlist.
    fetched = fetch_groups([
        ([(SHOW_FETCHER, r.show_id) for r in show_rows], SHOW_NEWS_MAX_FETCH),
        ([(COMPANY_FETCHER, fc.company_id) for fc in studios], COMPANY_NEWS_MAX_FETCH),
        (fact_keys(entries), WATCHLIST_MAX_FETCH),
    ], deadline)
    facts, news = fetched.get(SHOW_FETCHER, {}), fetched.get(COMPANY_FETCHER, {})
    hidden |= _hidden_keys(request.user, _studio_ids(news))
    # "Today" and the last-check day are the requesting device's, not the server's.
    today = local_today(request)
    watchlist = _watchlist_items(entries, facts_by_title(entries, fetched), region, today, request_tz(request))

    if checkpoint.seen_items is None:
        # From before the seen set: unread when released after the last
        # mark-seen day, until the next mark-seen records the set.
        last_seen_date = checkpoint.last_seen_at.astimezone(request_tz(request)).date()

        def is_unread(item, _key):
            return item["releaseDate"] > last_seen_date.isoformat()
    else:
        seen = set(_seen_keys(checkpoint.seen_items))

        def is_unread(_item, key):
            return key not in seen

    # `seenKey`: what the client sends back to mark-seen for an item it showed.
    items = [{**item, "seenKey": f"{key[0]}:{key[1]}", "isUnread": is_unread(item, key)}
             for item, key in _all_items(results, today, hidden, show_rows, facts, studios, news, watchlist)]
    unread_count = sum(1 for i in items if i["isUnread"])

    return Response({"items": items, "unreadCount": unread_count})


def _shown_now(request, region, today, results, studios, news):
    """The keys a poll would show from what is cached now, never TMDB."""
    show_rows = tracked_shows(request.user)
    entries = _watchlist_entries(request.user)
    # One read of each fetcher's cache: a show both tracked and on the watchlist is read once.
    cached = read_cached([(SHOW_FETCHER, r.show_id) for r in show_rows] + fact_keys(entries))
    watchlist = _watchlist_items(entries, facts_by_title(entries, cached), region, today, request_tz(request))
    # Muted titles are never shown, so never recorded.
    hidden = _hidden_keys(request.user, credit_ids(results) | {r.show_id for r in show_rows} | _studio_ids(news))
    return [key for _item, key in _all_items(
        results, today, hidden, show_rows, cached.get(SHOW_FETCHER, {}), studios, news, watchlist,
    )]


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def mark_notifications_seen(request):
    region = request_region(request)
    body = MarkSeenSerializer(data=request.data)
    body.is_valid(raise_exception=True)
    # Recorded: the notifications the client showed (`keys`), since the cache may
    # have changed since its poll; without them (a tab from before they were
    # sent), what a poll shows now. Then titles in the window hidden only because
    # they're watched, studio titles included, so unmarking one later doesn't
    # bring it back as unread. Then everything seen before: a person whose summary
    # isn't cached right now keeps their seen titles. Anything else is unread
    # later, whatever its date.
    today = local_today(request)
    # The poll's order: items tied on a date must fall the same side of MAX_ITEMS.
    followed = list(FollowedPerson.objects.filter(user=request.user).order_by("-followed_at", "-id"))
    summaries = cached_recent_credits([fp.person_id for fp in followed])
    results = [(fp, summaries.get(fp.person_id, [])) for fp in followed]
    # Studio news from the cache only, like show facts.
    studios = _studios(request.user)
    news = cached_companies([fc.company_id for fc in studios]) if studios else {}
    watched = watched_keys_for(request.user, credit_ids(results) | _studio_ids(news))
    shown = body.validated_data.get("keys")
    if shown is None:
        shown = _shown_now(request, region, today, results, studios, news)
    window = _window_items(results, today, set(), limit=None)
    window += _studio_items(studios, news, today, set(), set(), per_studio=None)
    hidden = list(dict.fromkeys(key for _item, key in window if key in watched))
    recorded = shown + hidden
    recorded_set = set(recorded)
    with transaction.atomic():
        checkpoint, _ = NotificationCheckpoint.objects.select_for_update().get_or_create(
            user=request.user, defaults={"last_seen_at": timezone.now(), "seen_items": []},
        )
        seen = recorded + [k for k in _seen_keys(checkpoint.seen_items) if k not in recorded_set]
        checkpoint.last_seen_at = timezone.now()
        checkpoint.seen_items = [list(k) for k in seen[:MAX_SEEN_ITEMS]]
        checkpoint.save(update_fields=["last_seen_at", "seen_items"])
    return Response(status=status.HTTP_204_NO_CONTENT)


# ── Muted titles (mute-notification-items) ────────────────────────────────────

@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def muted_list(request):
    if request.method == "GET":
        rows = MutedTitle.objects.filter(user=request.user).order_by("-muted_at", "-id")
        paginator = DefaultPagination()
        page = paginator.paginate_queryset(rows, request)
        return paginator.get_paginated_response(MutedTitleSerializer(page, many=True).data)

    body = MutedTitleSerializer(data=request.data)
    body.is_valid(raise_exception=True)
    entry, created = library_limits.get_or_create(
        "muted", request.user.id, request.user.muted_titles,  # related manager: sets user
        identity={"media_id": body.validated_data["media_id"], "media_type": body.validated_data["media_type"]},
        defaults={"title": body.validated_data.get("title", "")},
    )
    return Response(MutedTitleSerializer(entry).data, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def muted_detail(request, media_type: str, media_id: int):
    if media_type not in dict(MEDIA_TYPES):
        return Response({"detail": "Unknown media type."}, status=status.HTTP_400_BAD_REQUEST)
    entry = get_object_or_404(MutedTitle, user=request.user, media_type=media_type, media_id=media_id)
    entry.delete()
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def muted_bulk(request):
    """Create-only restore that keeps each mute's original time."""

    def build(user, media_type, item):
        return MutedTitle(
            user=user, media_id=item["mediaId"], media_type=media_type, title=item["title"],
            muted_at=timestamp_or_now(item.get("mutedAt")),
        )

    return bulk_import(
        request, model=MutedTitle, entry_serializer=BulkMutedTitleSerializer, build=build, limit="muted",
    )

