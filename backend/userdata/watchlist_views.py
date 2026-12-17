from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from . import library_limits
from .bulk_remove import requested_rows
from .models import WatchlistEntry
from .pagination import DefaultPagination
from .bulk_import import bulk_import, timestamp_or_now
from .serializers import BulkWatchlistImportEntrySerializer, WatchlistEntrySerializer


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def watchlist_list(request):
    if request.method == "GET":
        entries = WatchlistEntry.objects.filter(user=request.user).order_by("-added_at", "-id")
        paginator = DefaultPagination()
        page = paginator.paginate_queryset(entries, request)
        return paginator.get_paginated_response(WatchlistEntrySerializer(page, many=True).data)

    serializer = WatchlistEntrySerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    identity = {
        "media_id": serializer.validated_data["media_id"],
        "media_type": serializer.validated_data["media_type"],
    }
    rows = request.user.watchlist  # a related manager: get_or_create sets user
    entry, created = library_limits.get_or_create(
        "watchlist", request.user.id, rows, identity,
        defaults={
            "title": serializer.validated_data["title"],
            "poster_path": serializer.validated_data.get("poster_path"),
            "vote_average": serializer.validated_data.get("vote_average", 0),
            "note": serializer.validated_data.get("note", ""),
        },
    )
    return Response(
        WatchlistEntrySerializer(entry).data,
        status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
    )


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def watchlist_clear(request):
    WatchlistEntry.objects.filter(user=request.user).delete()
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def watchlist_bulk_remove(request):
    # No delete signals on the watchlist: a plain queryset delete is one statement.
    removed, _ = requested_rows(request, WatchlistEntry.objects.filter(user=request.user)).delete()
    return Response({"removed": removed})


@api_view(["DELETE", "PATCH"])
@permission_classes([IsAuthenticated])
def watchlist_detail(request, pk):
    entry = get_object_or_404(WatchlistEntry, pk=pk, user=request.user)
    if request.method == "DELETE":
        entry.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
    serializer = WatchlistEntrySerializer(entry, data=request.data, partial=True)
    serializer.is_valid(raise_exception=True)
    serializer.save()
    return Response(serializer.data)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def bulk_watchlist(request):
    built_pin = False

    def build(user, media_type, item):
        nonlocal built_pin
        vote_average = item.get("voteAverage")
        built_pin = built_pin or item.get("pinnedAt") is not None
        return WatchlistEntry(
            user=user,
            media_id=item["mediaId"],
            media_type=media_type,
            title=item["title"],
            poster_path=item.get("posterPath"),
            vote_average=0 if vote_average is None else vote_average,
            added_at=timestamp_or_now(item.get("addedAt")),
            pinned_at=item.get("pinnedAt"),
            note=item.get("note", ""),
        )

    def unpin_beyond_room(user, ids):
        """A restore never pins past the pin limit: the restored pins beyond
        the room left keep their entry, unpinned (newest pins first to go).
        Counted under the limit's lock, after the insert, in its transaction."""
        if not built_pin:
            return {}  # nearly every import: no pins, no query
        new_pins = WatchlistEntry.objects.filter(pk__in=ids, pinned_at__isnull=False)
        others = WatchlistEntry.objects.filter(user=user, pinned_at__isnull=False).exclude(pk__in=ids)
        room = library_limits.room("watchlist_pins", user.id, others)
        dropped = list(new_pins.order_by("pinned_at", "id").values_list("pk", flat=True)[room:])
        if dropped:
            WatchlistEntry.objects.filter(pk__in=dropped).update(pinned_at=None)
        return {"pinsDropped": len(dropped)}

    return bulk_import(
        request, model=WatchlistEntry, entry_serializer=BulkWatchlistImportEntrySerializer, build=build,
        limit="watchlist", after_insert=unpin_beyond_room, name_single=True,
    )
