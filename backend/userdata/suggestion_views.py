"""follow-suggestions: people the user keeps watching, offered to follow.

Counted from the top-billed cast saved with the user's watched titles
(`TMDBMediaCache.top_cast`), so a suggestion costs no TMDB call. People the
user follows or hid ("Not interested", `HiddenSuggestion`) are left out.

The count reads every watched title's cast, so it is saved per user (the
`follow_suggestions` cache alias) until their watched titles or the cast saved
with them change; who is left out is read on every request.
"""
from collections import Counter
from itertools import islice

from django.core.cache import caches
from django.db.models import Count, Exists, Max, OuterRef
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle

from . import library_limits
from .bulk_import import bulk_import, timestamp_or_now
from .models import FollowedPerson, HiddenSuggestion, TMDBMediaCache, WatchedEntry
from .pagination import DefaultPagination
from .serializers import INT32_MAX, BulkHiddenSuggestionSerializer, HiddenSuggestionInputSerializer

# A person is suggested once they're in this many watched titles' top cast.
SUGGEST_MIN_TITLES = 3
SUGGEST_MAX = 20
COUNTS_TTL = 24 * 60 * 60


class FollowSuggestionsThrottle(UserRateThrottle):
    """The page asks once per load and after a follow or hide."""

    scope = "follow_suggestions"


def _cast_people(top_cast):
    """(person id, name, photo path) of each well-formed entry, once per id."""
    seen = set()
    for c in top_cast if isinstance(top_cast, list) else ():
        if not isinstance(c, dict):
            continue
        person_id, name = c.get("id"), c.get("name")
        if not isinstance(person_id, int) or not 1 <= person_id <= INT32_MAX or person_id in seen:
            continue
        if not isinstance(name, str) or not name:
            continue
        seen.add(person_id)
        path = c.get("profile_path")
        yield person_id, name, path if isinstance(path, str) and path else None


def _counted_people(user):
    """[(person id, name, photo path, count)] of everyone in at least
    SUGGEST_MIN_TITLES of the user's watched titles, most titles first,
    followed and hidden ones included."""
    own = WatchedEntry.objects.filter(user=user)
    titles = TMDBMediaCache.objects.filter(
        Exists(own.filter(media_id=OuterRef("media_id"), media_type=OuterRef("media_type"))), not_found=False,
    )
    # Ids only grow, so the same count and highest id are the same watched
    # titles; `cached_at` moves whenever a title's cast is saved again. Read
    # before counting: a change meanwhile saves an older stamp, and is counted next time.
    stamp = (
        own.aggregate(n=Count("id"), top=Max("id")),
        titles.aggregate(n=Count("id"), newest=Max("cached_at")),
    )
    store, key = caches["follow_suggestions"], f"people:v1:{user.id}"
    saved = store.get(key)
    if saved is not None and saved[0] == stamp:
        return saved[1]

    # Oldest first, so a newer row's name and photo win.
    casts = titles.order_by("cached_at", "id").values_list("top_cast", flat=True)
    counts = Counter()
    names, photos = {}, {}
    for top_cast in casts.iterator(chunk_size=2_000):
        for person_id, name, path in _cast_people(top_cast):
            counts[person_id] += 1
            names[person_id] = name
            if path:
                photos[person_id] = path

    ranked = sorted(
        (pid for pid, n in counts.items() if n >= SUGGEST_MIN_TITLES),
        key=lambda pid: (-counts[pid], names[pid].casefold(), pid),
    )
    people = [(pid, names[pid], photos.get(pid), counts[pid]) for pid in ranked]
    store.set(key, (stamp, people), COUNTS_TTL)
    return people


def suggestions_for(user):
    """[{personId, name, profilePath, count}], most watched titles first."""
    left_out = set(FollowedPerson.objects.filter(user=user).values_list("person_id", flat=True))
    left_out |= set(HiddenSuggestion.objects.filter(user=user).values_list("person_id", flat=True))
    shown = (p for p in _counted_people(user) if p[0] not in left_out)
    return [
        {"personId": pid, "name": name, "profilePath": path, "count": count}
        for pid, name, path, count in islice(shown, SUGGEST_MAX)
    ]


@api_view(["GET"])
@permission_classes([IsAuthenticated])
@throttle_classes([FollowSuggestionsThrottle])
def follow_suggestions(request):
    return Response(suggestions_for(request.user))


def _hidden_data(row):
    return {"id": row.id, "personId": row.person_id, "name": row.name, "hiddenAt": row.hidden_at}


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def hidden_suggestions_list(request):
    if request.method == "GET":
        rows = HiddenSuggestion.objects.filter(user=request.user).order_by("-hidden_at", "-id")
        paginator = DefaultPagination()
        page = paginator.paginate_queryset(rows, request)
        return paginator.get_paginated_response([_hidden_data(r) for r in page])

    body = HiddenSuggestionInputSerializer(data=request.data)
    body.is_valid(raise_exception=True)
    row, created = library_limits.get_or_create(
        "hidden_people", request.user.id, request.user.hidden_suggestions,  # related manager: sets user
        identity={"person_id": body.validated_data["personId"]},
        defaults={"name": body.validated_data["name"]},
    )
    return Response(_hidden_data(row), status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def hidden_suggestions_detail(request, person_id: int):
    # Idempotent, like unfollowing: a person already restored is no error.
    HiddenSuggestion.objects.filter(user=request.user, person_id=person_id).delete()
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def hidden_suggestions_bulk(request):
    """Create-only restore that keeps each person's original hidden time."""

    def build(user, _media_type, item):
        return HiddenSuggestion(
            user=user, person_id=item["personId"], name=item["name"],
            hidden_at=timestamp_or_now(item.get("hiddenAt")),
        )

    return bulk_import(
        request, model=HiddenSuggestion, entry_serializer=BulkHiddenSuggestionSerializer, build=build,
        identity=("personId", "person_id"), limit="hidden_people",
    )
