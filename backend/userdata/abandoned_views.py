"""did-not-finish: the "Didn't finish" shelf, titles started and abandoned.

A title is never both watched and on the shelf: a shelf add refuses a watched
title (the bulk import skips it), and every watched add takes the title off
the shelf (`drop_watched_from_shelf`, in the watched add's transaction).
Both sides take `shelf_lock` before they check or drop, so a shelf add and a
watched add racing on one title can't both commit.
"""
from django.db import connection, transaction
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from . import library_limits
from .bulk_import import bulk_import, timestamp_or_now
from .bulk_remove import titles_q
from .models import AbandonedEntry, WatchedEntry
from .pagination import DefaultPagination
from .serializers import AbandonedEntrySerializer, BulkAbandonedEntrySerializer
from .signals import schedule_refresh

ALREADY_WATCHED = "This title is in your watched history, so it can't go on your Didn't finish shelf."

# First key of the per-user shelf lock (pg's two-int form, second key the user
# id), distinct from the other advisory lock namespaces (7311-7313).
SHELF_LOCK_NAMESPACE = 7314


def shelf_lock(user_id):
    """Serialize a user's shelf adds with their watched adds until the
    transaction ends. Always taken after any library-limit lock (the limit
    lock comes first on every path), so the two can't deadlock."""
    with connection.cursor() as cursor:
        cursor.execute("SELECT pg_advisory_xact_lock(%s, %s)", [SHELF_LOCK_NAMESPACE, user_id])


def drop_watched_from_shelf(user_id, keys):
    """Remove the user's shelf rows for the titles just marked watched
    (`keys`: (media_id, media_type) pairs). Called inside a watched add's
    transaction, after the insert, under `shelf_lock`. One DELETE: nothing
    references the shelf, and the watched add already schedules the
    recommendations refresh."""
    shelf_lock(user_id)
    rows = AbandonedEntry.objects.filter(user_id=user_id).filter(titles_q(keys))
    return rows._raw_delete(rows.db)


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def abandoned_list(request):
    if request.method == "GET":
        entries = AbandonedEntry.objects.filter(user=request.user).order_by("-abandoned_at", "-id")
        paginator = DefaultPagination()
        page = paginator.paginate_queryset(entries, request)
        return paginator.get_paginated_response(AbandonedEntrySerializer(page, many=True).data)

    serializer = AbandonedEntrySerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    identity = {
        "media_id": serializer.validated_data["media_id"],
        "media_type": serializer.validated_data["media_type"],
    }
    watched = WatchedEntry.objects.filter(user=request.user, **identity)
    rows = request.user.abandoned  # a related manager: get_or_create sets user
    with transaction.atomic():
        if watched.exists():
            raise ValidationError({"detail": ALREADY_WATCHED})
        entry = rows.filter(**identity).first()
        created = False
        if entry is None:
            # Limit lock, then shelf lock (the order every path takes them),
            # then the watched check again: a watched add can't land between.
            library_limits.check_room("abandoned", request.user.id, rows)
            shelf_lock(request.user.id)
            if watched.exists():
                raise ValidationError({"detail": ALREADY_WATCHED})
            entry, created = rows.get_or_create(**identity, defaults={
                "title": serializer.validated_data["title"],
                "poster_path": serializer.validated_data.get("poster_path"),
                "vote_average": serializer.validated_data.get("vote_average", 0),
            })
    return Response(
        AbandonedEntrySerializer(entry).data,
        status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
    )


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def abandoned_detail(request, pk):
    entry = get_object_or_404(AbandonedEntry, pk=pk, user=request.user)
    entry.delete()  # post_delete schedules the refresh
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def bulk_abandoned(request):
    def build(user, media_type, item):
        vote_average = item.get("voteAverage")
        return AbandonedEntry(
            user=user,
            media_id=item["mediaId"],
            media_type=media_type,
            title=item["title"],
            poster_path=item.get("posterPath"),
            vote_average=0 if vote_average is None else vote_average,
            abandoned_at=timestamp_or_now(item.get("abandonedAt")),
        )

    def watched_keys(user, ids):
        # Watched titles never go on the shelf: counted as skipped. Checked
        # under the shelf lock (after bulk_import's limit lock), held through
        # the insert, so a racing watched add can't slip in.
        shelf_lock(user.id)
        return set(
            WatchedEntry.objects.filter(user=user, media_id__in=ids).values_list("media_id", "media_type")
        )

    def after_insert(user, ids):
        # The insert sends no post_save, so the signal's refresh never fires.
        if ids:
            schedule_refresh(user.id)

    return bulk_import(
        request, model=AbandonedEntry, entry_serializer=BulkAbandonedEntrySerializer, build=build,
        after_insert=after_insert, limit="abandoned", also_existing=watched_keys,
    )
