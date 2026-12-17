"""rewatches: later viewings of titles the user already watched.

WatchedEntry stays the first watch and the only source of "watched": nothing
here changes it. A rewatch exists only for a watched title, so every path that
removes a watch goes through `remove_watches`.
"""
from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from . import library_limits
from .bulk_import import bulk_import, timestamp_or_now
from .bulk_remove import titles_q
from .models import Rewatch, WatchedEntry
from .pagination import DefaultPagination
from .serializers import BulkRewatchSerializer, RewatchFilterSerializer, RewatchSerializer
from .timezones import request_tz_name, valid_tz_name

NOT_WATCHED = "Mark this title as watched before logging a rewatch."


def remove_watches(user_id, keys=None):
    """Remove the watches of the titles in `keys` ((media_id, media_type)
    pairs), or all of the user's, with their rewatches. Returns how many of
    each. Call in a transaction, and start the recommendations refresh: one
    DELETE each, so no per-row post_delete does. Safe only because nothing
    references either model (test_watched and test_clear_library pin that).

    The watches go first: a rewatch being logged meanwhile holds its watch's
    row (`_watched_keys`), so once they're gone it is either committed and
    removed here, or waiting to find the watch gone."""
    watches = WatchedEntry.objects.filter(user_id=user_id)
    rewatches = Rewatch.objects.filter(user_id=user_id)
    if keys is not None:
        match = titles_q(keys)
        watches, rewatches = watches.filter(match), rewatches.filter(match)
    removed = watches._raw_delete(watches.db)
    return removed, rewatches._raw_delete(rewatches.db)


def _watched_keys(user, media_ids):
    """Which of the titles are watched, holding those rows until the
    transaction ends so they can't be unmarked under the insert. Taken after
    the limit lock on every path, so the two can't deadlock."""
    rows = WatchedEntry.objects.select_for_update(no_key=True).filter(user=user, media_id__in=media_ids)
    return set(rows.order_by("pk").values_list("media_id", "media_type"))


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def rewatch_list(request):
    if request.method == "GET":
        query = RewatchFilterSerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        rows = Rewatch.objects.filter(user=request.user, **query.validated_data).order_by("-watched_at", "-id")
        paginator = DefaultPagination()
        page = paginator.paginate_queryset(rows, request)
        return paginator.get_paginated_response(RewatchSerializer(page, many=True).data)

    body = RewatchSerializer(data=request.data)
    body.is_valid(raise_exception=True)
    data = body.validated_data
    key = (data["media_id"], data["media_type"])
    with transaction.atomic():
        row, created = library_limits.get_or_create(
            "rewatches", request.user.id, request.user.rewatches,  # related manager: sets user
            identity={
                "media_id": key[0], "media_type": key[1],
                "watched_at": timestamp_or_now(data.get("watched_at")),
            },
            defaults={
                # The logging device's zone fixes this viewing's day everywhere.
                "watched_tz": request_tz_name(request),
                "runtime_minutes": data.get("runtime_minutes"),
                "platform": data.get("platform"),
            },
        )
        if key not in _watched_keys(request.user, [key[0]]):
            raise ValidationError({"detail": NOT_WATCHED})  # rolls the insert back
    return Response(
        RewatchSerializer(row).data, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK
    )


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def rewatch_detail(request, pk):
    get_object_or_404(Rewatch, pk=pk, user=request.user).delete()
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def rewatch_bulk(request):
    """Create-only restore. A rewatch already there at the same time is
    skipped; one whose title isn't watched is left out (`notAllowed`)."""

    def build(user, media_type, item):
        return Rewatch(
            user=user,
            media_id=item["mediaId"],
            media_type=media_type,
            watched_at=item["watchedAt"],
            # The row's own zone only, as in the watched import.
            watched_tz=valid_tz_name(item.get("watchedTz")),
            runtime_minutes=item.get("runtimeMinutes"),
            platform=item.get("platform"),
        )

    return bulk_import(
        request, model=Rewatch, entry_serializer=BulkRewatchSerializer, build=build, limit="rewatches",
        moment=("watchedAt", "watched_at"), titles_allowed=_watched_keys,
    )
