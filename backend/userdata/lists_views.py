from contextlib import contextmanager
from itertools import count, repeat

from django.db import IntegrityError, connection, transaction
from django.db.models import Count, Max, prefetch_related_objects
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from . import library_limits
from .bulk_import import bulk_import, timestamp_or_now
from .bulk_remove import requested_rows
from .models import UserList, UserListItem
from .pagination import DefaultPagination
from .serializers import (
    BulkWatchlistEntrySerializer, ItemMoveSerializer, ItemNoteSerializer, UserListSerializer, UserListItemSerializer,
)


def _locked_list(request, pk):
    """The user's list, locked until the transaction ends. `no_key` so adds to
    an unranked list (which only reference the row) don't wait for it."""
    return get_object_or_404(UserList.objects.select_for_update(no_key=True), pk=pk, user=request.user)


@contextmanager
def _ranking(request, user_list):
    """ranked-lists: run a change to a ranked list's items in one transaction
    under the list's row lock, so the ranks stay 1 to N. Yields the locked list,
    or None (and no lock) for an unranked one. An add racing the switch to
    ranked can still land without a rank: it shows last, and the next change to
    the list numbers it."""
    if not user_list.ranked:
        yield None
        return
    with transaction.atomic():
        locked = _locked_list(request, user_list.pk)
        yield locked if locked.ranked else None


def _write_ranks(items):
    """Number `items` 1 to N in the order given, writing only what changed. One
    set-based UPDATE: a removal near the top shifts up to 2,000 rows, and
    bulk_update builds a CASE branch for each while the list is locked."""
    changed = []
    for position, item in enumerate(items, start=1):
        if item.position != position:
            item.position = position
            changed.append(item)
    if not changed:
        return
    with connection.cursor() as cursor:
        cursor.execute(
            f"UPDATE {connection.ops.quote_name(UserListItem._meta.db_table)} AS item SET position = ranks.position"
            " FROM unnest(%s::bigint[], %s::int[]) AS ranks(id, position) WHERE item.id = ranks.id",
            [[item.pk for item in changed], [item.position for item in changed]],
        )


def _renumber(ranked):
    """Close the gaps in a ranked list. Call under its lock."""
    _write_ranks(ranked.ordered_items())


def _new_ranks(ranked):
    """The positions for items added now: after the last rank, in the order
    asked for, or None each for an unranked list."""
    if ranked is None:
        return repeat(None)
    ranks = ranked.items.aggregate(items=Count("pk"), placed=Count("position"), last=Max("position"))
    if not ranks["items"] == ranks["placed"] == (ranks["last"] or 0):
        _renumber(ranked)  # an item an add left without a rank (see _ranking)
    return count(ranks["items"] + 1)


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def lists_list(request):
    if request.method == "GET":
        user_lists = UserList.objects.filter(user=request.user).prefetch_related("items").order_by("-created_at", "-id")
        paginator = DefaultPagination()
        page = paginator.paginate_queryset(user_lists, request)
        return paginator.get_paginated_response(UserListSerializer(page, many=True).data)

    serializer = UserListSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    with transaction.atomic():
        library_limits.check_room("lists", request.user.id, UserList.objects.filter(user=request.user))
        user_list = UserList.objects.create(
            user=request.user,
            name=serializer.validated_data["name"],
            description=serializer.validated_data.get("description", ""),
            created_at=timestamp_or_now(serializer.validated_data.get("created_at")),
            # A copy or a restore creates the list ranked, then adds in rank order.
            ranked=serializer.validated_data.get("ranked", False),
        )
    return Response(UserListSerializer(user_list).data, status=status.HTTP_201_CREATED)


@api_view(["DELETE", "PATCH"])
@permission_classes([IsAuthenticated])
def lists_detail(request, pk):
    if request.method == "PATCH":
        with transaction.atomic():
            # Locked: the save writes every field, so a rename racing the
            # ranked switch would put the old value back.
            user_list = _locked_list(request, pk)
            serializer = UserListSerializer(instance=user_list, data=request.data, partial=True)
            serializer.is_valid(raise_exception=True)
            user_list = serializer.save()
            if serializer.validated_data.get("ranked"):
                # Items ranked before come first, in that order; the rest follow newest first.
                prefetch_related_objects([user_list], "items")  # read once, for the answer too
                _renumber(user_list)
            return Response(serializer.data)
    get_object_or_404(UserList, pk=pk, user=request.user).delete()
    return Response(status=status.HTTP_204_NO_CONTENT)


def _not_found_if_list_gone(request, list_pk, error):
    """An item insert failed its list FK: the list was deleted mid-request.
    That's a 404; any other integrity error is a real bug and re-raises."""
    if UserList.objects.filter(pk=list_pk, user=request.user).exists():
        raise error
    return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def list_items_create(request, list_pk):
    user_list = get_object_or_404(UserList, pk=list_pk, user=request.user)
    serializer = UserListItemSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    identity = {
        "media_id": serializer.validated_data["media_id"],
        "media_type": serializer.validated_data["media_type"],
    }
    try:
        with _ranking(request, user_list) as ranked:
            item, created = library_limits.get_or_create(
                "list_items", request.user.id, user_list.items, identity,
                defaults={
                    "title": serializer.validated_data["title"],
                    "poster_path": serializer.validated_data.get("poster_path"),
                    "vote_average": serializer.validated_data.get("vote_average", 0),
                    "note": serializer.validated_data.get("note", ""),
                    "position": next(_new_ranks(ranked)),
                },
            )
    except IntegrityError as error:
        return _not_found_if_list_gone(request, list_pk, error)
    return Response(
        UserListItemSerializer(item).data,
        status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
    )


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def list_items_bulk(request, list_pk):
    """Bulk-add items to one list (backup restore, CSV list import). Same rules
    as the other bulk endpoints; an entry's `addedAt` is kept, so a restored
    list keeps its dates and order. A ranked list takes them after its last
    rank, in request order."""
    user_list = get_object_or_404(UserList, pk=list_pk, user=request.user)

    def build(user, media_type, item):
        vote_average = item.get("voteAverage")
        return UserListItem(
            user_list=user_list,
            media_id=item["mediaId"],
            media_type=media_type,
            title=item["title"],
            poster_path=item.get("posterPath"),
            vote_average=0 if vote_average is None else vote_average,
            added_at=timestamp_or_now(item.get("addedAt")),
            note=item.get("note", ""),
            position=next(ranks),
        )

    # A list item's entry is a watchlist entry's: media identity, title,
    # poster, vote, an optional addedAt and note.
    try:
        with _ranking(request, user_list) as ranked:
            ranks = _new_ranks(ranked)
            return bulk_import(
                request,
                model=UserListItem,
                entry_serializer=BulkWatchlistEntrySerializer,
                build=build,
                scope={"user_list": user_list},
                limit="list_items",
            )
    except IntegrityError as error:
        # The list FK is deferred, so this surfaces at commit.
        return _not_found_if_list_gone(request, list_pk, error)


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def list_items_clear(request, list_pk):
    user_list = get_object_or_404(UserList, pk=list_pk, user=request.user)
    user_list.items.all().delete()
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def list_items_bulk_remove(request, list_pk):
    user_list = get_object_or_404(UserList, pk=list_pk, user=request.user)
    with _ranking(request, user_list) as ranked:
        removed, _ = requested_rows(request, user_list.items.all()).delete()
        if ranked is not None:
            _renumber(ranked)
    return Response({"removed": removed})


@api_view(["DELETE", "PATCH"])
@permission_classes([IsAuthenticated])
def list_items_detail(request, list_pk, item_pk):
    user_list = get_object_or_404(UserList, pk=list_pk, user=request.user)
    item = get_object_or_404(UserListItem, pk=item_pk, user_list=user_list)
    if request.method == "PATCH":
        # item-notes: the note is the one field a list item's owner edits.
        body = ItemNoteSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        item.note = body.validated_data["note"]
        item.save(update_fields=["note"])
        return Response(UserListItemSerializer(item).data)
    with _ranking(request, user_list) as ranked:
        item.delete()
        if ranked is not None:
            _renumber(ranked)
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def list_items_move(request, list_pk, item_pk):
    """ranked-lists: move one item to a rank, shifting those in between. One
    move rather than the whole order, so a stale tab still does what its user
    asked. Answers with the list as it is now."""
    body = ItemMoveSerializer(data=request.data)
    with transaction.atomic():
        user_list = _locked_list(request, list_pk)
        prefetch_related_objects([user_list], "items")  # read once, for the answer too
        items = user_list.ordered_items()
        index = next((i for i, item in enumerate(items) if item.pk == item_pk), None)
        if index is None:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        body.is_valid(raise_exception=True)
        if not user_list.ranked:
            return Response({"detail": "This list isn't ranked."}, status=status.HTTP_400_BAD_REQUEST)
        # insert() past the end appends, which clamps the position to N.
        items.insert(body.validated_data["position"] - 1, items.pop(index))
        _write_ranks(items)
        return Response(UserListSerializer(user_list).data)
