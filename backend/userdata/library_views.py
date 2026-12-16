"""Refresh the title, poster and score stored with a user's library rows.

A library row copies these at the moment it was added, so a title added before
release keeps score 0 (and often no poster) for good. A detail page already has
TMDB's current values, so it sends them here when a stored copy is out of date.
Edit Profile's repair sends the posters it looked up, many titles at once
(library-repair).

Every update is a QuerySet.update(): no post_save fires, so no recommendations
refresh starts (none of these fields feed recommendations), and no other field
(timestamps, runtime, platform, rating, review) is touched.
"""

from django.db import transaction
from django.db.models import Case, F, Q, Value, When
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import AbandonedEntry, RatingEntry, UserListItem, WatchedEntry, WatchlistEntry
from .serializers import LibrarySnapshotBulkSerializer, LibrarySnapshotSerializer

# A score moves only by a meaningful step (or from 0), so a visit doesn't write
# on every decimal wobble. The epsilon keeps 7.4 vs 7.3 (a float difference of
# 0.0999…) on the "changed" side. Mirrors src/utils/librarySnapshot.ts.
SCORE_STEP = 0.1
_EPSILON = 1e-9


def _score_changed(score):
    step = SCORE_STEP - _EPSILON
    changed = Q(vote_average__lte=score - step) | Q(vote_average__gte=score + step)
    if score > 0:
        changed |= Q(vote_average=0)
    return changed


def _apply(queryset, changes):
    """One UPDATE over the rows where any field differs; each field is set only
    on the rows where that field differs, and kept elsewhere."""
    stale = Q(pk__isnull=True)
    for _field, cond, _value in changes:
        stale |= cond
    rows = queryset.filter(stale)
    return rows.update(**{
        field: Case(When(cond, then=Value(value)), default=F(field))
        for field, cond, value in changes
    })


def _refresh_title(user, data):
    """Bring every row `user` has for one title up to date with `data` (a
    validated LibrarySnapshotSerializer item). Returns how many rows changed.
    Call inside a transaction."""
    identity = {"media_id": data["media_id"], "media_type": data["media_type"]}
    title = data.get("title", "")
    poster = data.get("poster_path") or None
    score = data.get("vote_average")

    # A blank or missing value is unknown: its field is left out, so a stored
    # copy is never erased and Value(None) is never set.
    title_only = [("title", ~Q(title=title), title)] if title else []
    media_changes = list(title_only)
    if poster:
        media_changes.append(("poster_path", Q(poster_path__isnull=True) | ~Q(poster_path=poster), poster))
    if score is not None:
        media_changes.append(("vote_average", _score_changed(score), score))

    updated = 0
    if media_changes:
        updated += _apply(WatchlistEntry.objects.filter(user=user, **identity), media_changes)
        updated += _apply(WatchedEntry.objects.filter(user=user, **identity), media_changes)
        updated += _apply(UserListItem.objects.filter(user_list__user=user, **identity), media_changes)
        updated += _apply(AbandonedEntry.objects.filter(user=user, **identity), media_changes)
    if title_only:
        updated += _apply(RatingEntry.objects.filter(user=user, **identity), title_only)
    return updated


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def library_snapshot(request):
    serializer = LibrarySnapshotSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    with transaction.atomic():
        updated = _refresh_title(request.user, serializer.validated_data)
    return Response({"updated": updated})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def library_snapshot_bulk(request):
    """`{"items": [...]}`: the same update for up to SNAPSHOT_BULK_MAX titles,
    all or nothing."""
    serializer = LibrarySnapshotBulkSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    with transaction.atomic():
        updated = sum(_refresh_title(request.user, item) for item in serializer.validated_data["items"])
    return Response({"updated": updated})
