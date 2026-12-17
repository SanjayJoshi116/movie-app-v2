"""Shared implementation of the bulk import endpoints (watched, watchlist,
ratings, list items, followed people, episode progress)."""

from django.contrib.auth.models import User
from django.db import IntegrityError, connection, transaction
from django.utils import timezone
from rest_framework import status
from rest_framework.response import Response

from . import library_limits
from .serializers import BulkImportSerializer

MAX_BULK_ENTRIES = 500


def inserted_ids(model, objs):
    """Insert `objs`, skipping any that hit a unique constraint, and return the
    primary keys of the rows actually inserted.

    `bulk_create(ignore_conflicts=True)` can't say which rows it skipped, so a
    row another request created between the pre-check and the insert used to
    be counted as added. PostgreSQL only (the project's one database).
    """
    if not objs:
        return []
    fields = [f for f in model._meta.concrete_fields if not f.primary_key]
    quote = connection.ops.quote_name
    columns = ", ".join(quote(f.column) for f in fields)
    row = "(" + ", ".join(["%s"] * len(fields)) + ")"
    params = [
        # pre_save applies auto_now and friends, as a normal save would.
        f.get_db_prep_save(f.pre_save(obj, add=True), connection)
        for obj in objs for f in fields
    ]
    sql = (
        f"INSERT INTO {quote(model._meta.db_table)} ({columns}) "
        f"VALUES {', '.join([row] * len(objs))} ON CONFLICT DO NOTHING RETURNING {quote(model._meta.pk.column)}"
    )
    with connection.cursor() as cursor:
        cursor.execute(sql, params)
        return [row[0] for row in cursor.fetchall()]


def bulk_import(
    request, *, model, entry_serializer, build, after_insert=None, max_entries=MAX_BULK_ENTRIES, scope=None,
    identity=None, limit=None, also_existing=None, name_single=False,
    moment=None, titles_allowed=None,
):
    """Validate a `{"entries": [...], "mediaType": ...}` body and create the
    entries that don't exist yet.

    - All-or-nothing: any malformed entry rejects the request with
      400 {"entries": {"<index>": errors}} before the DB is touched.
    - An entry with no mediaId is skipped (the CSV importers rely on this).
    - Create-only: (media_id, media_type) pairs the user already has, and
      repeats within the request, are left untouched and counted as skipped.
    - `limit` names the collection's `library_limits` entry: new entries are
      inserted only until it's full (request order), the rest are `overLimit`.
    - The counts add up to the entries sent:
      added + skipped + ignored (no id) + overLimit (+ notAllowed).

    `build(user, media_type, validated_entry)` returns an unsaved instance.
    `identity=(entry_field, model_field)` keys entries on one id instead of
    (mediaId, mediaType), for models like followed people (`personId`) and
    episode progress (`showId`); `build` then gets `media_type=None`.
    `scope` is the filter that selects the rows an entry could collide with
    (default `{"user": request.user}`; list items pass `{"user_list": ...}`).
    `after_insert(user, ids)` runs inside the transaction with the new rows'
    primary keys (possibly none), so anything it defers with on_commit sees
    the new rows; it may return extra fields for the response (the
    watchlist's `pinsDropped`). `also_existing(user, ids)`
    returns more (media_id, media_type) keys to skip as if present (the
    shelf skips watched titles). `name_single` adds the new row's `id` to the
    answer when the request held exactly one entry and it was added, so an
    Undo can remove it again without reloading the collection.
    `moment=(entry_field, model_field)` adds a required time to the key, for a
    collection holding one title several times (rewatches).
    `titles_allowed(user, ids)` returns the (media_id, media_type) keys that may
    be added; entries for other titles are left out and counted as `notAllowed`
    (in the answer only with this option) instead of `skipped`.
    """
    body = BulkImportSerializer(data=request.data)
    body.is_valid(raise_exception=True)
    entries = body.validated_data["entries"]
    if not isinstance(entries, list):
        return Response({"detail": "entries must be a list."}, status=status.HTTP_400_BAD_REQUEST)
    if len(entries) > max_entries:
        return Response(
            {"detail": f"entries must not exceed {max_entries} items."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    default_type = body.validated_data["mediaType"]
    # What tells two entries apart, as (entry field, model field); the id comes first.
    key_fields = [identity] if identity else [("mediaId", "media_id"), ("mediaType", "media_type")]
    if moment:
        key_fields.append(moment)
    id_field, model_id_field = key_fields[0]

    valid_items = []
    ignored = 0
    errors = {}
    for index, item in enumerate(entries):
        if not isinstance(item, dict):
            errors[str(index)] = ["Must be an object."]
            continue
        if item.get(id_field) in (None, ""):
            ignored += 1
            continue
        entry = entry_serializer(data=item)
        if entry.is_valid():
            valid = entry.validated_data
            if not identity:
                valid["mediaType"] = valid.get("mediaType") or default_type
            valid_items.append(valid)
        else:
            errors[str(index)] = entry.errors
    if errors:
        return Response({"entries": errors}, status=status.HTTP_400_BAD_REQUEST)

    # De-duplicate on the validated (int id, type), so 5 and "5" are one title.
    unique = {}
    for item in valid_items:
        unique.setdefault(tuple(item[field] for field, _ in key_fields), item)

    user = request.user
    owner = scope if scope is not None else {"user": user}
    try:
        with transaction.atomic():
            # Lock before the pre-check, so a racing single add can't land
            # between it and the count and use up room for a duplicate.
            room = None if limit is None else library_limits.room(limit, user.id, model.objects.filter(**owner))
            # The pre-check skips what's already there; a concurrent create
            # without the limit lock can still slip in before the insert, which
            # then skips it too and counts only the rows it really inserted.
            ids = {key[0] for key in unique}
            rows = model.objects.filter(**owner, **{f"{model_id_field}__in": ids})
            existing = set(rows.values_list(*(column for _, column in key_fields)))
            if also_existing is not None:
                existing |= also_existing(user, ids)
            not_allowed = 0
            if titles_allowed is not None:
                allowed = titles_allowed(user, ids)
                not_allowed = sum((item[id_field], item["mediaType"]) not in allowed for item in valid_items)
                unique = {key: item for key, item in unique.items() if key[:2] in allowed}
            to_create = [
                build(user, None if identity else item["mediaType"], item)
                for key, item in unique.items() if key not in existing
            ]
            over_limit = 0
            if room is not None:
                over_limit = max(0, len(to_create) - room)
                to_create = to_create[:room]
            ids_added = inserted_ids(model, to_create)
            added = len(ids_added)
            extra = (after_insert(user, ids_added) if after_insert is not None else None) or {}
            if name_single and len(entries) == 1 and ids_added:
                extra = {**extra, "id": ids_added[0]}
            if titles_allowed is not None:
                extra = {**extra, "notAllowed": not_allowed}
    except IntegrityError:
        # FKs are deferred, so a user deleted mid-import surfaces at commit.
        # Their session is gone: 401, not a 500. Anything else is a real bug.
        if User.objects.filter(pk=user.pk).exists():
            raise
        return Response({"detail": "Your account no longer exists."}, status=status.HTTP_401_UNAUTHORIZED)

    return Response(
        {
            "added": added, "skipped": len(valid_items) - added - over_limit - not_allowed, "ignored": ignored,
            "overLimit": over_limit, **extra,
        },
        status=status.HTTP_200_OK,
    )


def timestamp_or_now(value):
    """A supplied (already validated) timestamp, or the model default."""
    return value if value is not None else timezone.now()
