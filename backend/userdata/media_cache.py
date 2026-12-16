"""The shared title-details cache (TMDBMediaCache): reading it and storing a
TMDB details answer into it.

Used by the recommendations cache fill and by the metadata backfill
(shared-title-metadata), so one TMDB fetch per title serves both. Here rather
than in either module because `recommendations` imports `metadata_backfill`.
Calling-thread code only: every function here touches the database.
"""
from datetime import timedelta

from django.db import IntegrityError
from django.utils import timezone
from psycopg2 import errorcodes

from .models import CACHE_TTL_DAYS, TMDBMediaCache

_LOOKUP_CHUNK = 1000


def is_fresh(cached):
    return cached is not None and cached.cached_at >= timezone.now() - timedelta(days=CACHE_TTL_DAYS)


def cached_rows(entries):
    """{(media_id, media_type): TMDBMediaCache row} for the entries that have one."""
    ids_by_type = {}
    for e in entries:
        ids_by_type.setdefault(e.media_type, set()).add(e.media_id)
    rows = {}
    for media_type, ids in ids_by_type.items():
        ids = sorted(ids)
        for i in range(0, len(ids), _LOOKUP_CHUNK):
            for row in TMDBMediaCache.objects.filter(media_type=media_type, media_id__in=ids[i:i + _LOOKUP_CHUNK]):
                rows[(row.media_id, row.media_type)] = row
    return rows


def store_details(entry, details, cached):
    """Upsert `details` for entry's title, else keep `cached`.

    Never cache a failure: writing empty genres/cast here used to replace good
    data and hide the title for a whole CACHE_TTL_DAYS. With no details, keep
    any existing (even stale) row; with none, store nothing so the next run
    retries. A TMDB 404 is not a failure: it arrives as not-found details
    (tmdb_client.fetch_title_details) and is stored, so the title isn't
    refetched every run.
    """
    if details is None:
        return cached
    try:
        cached, _ = TMDBMediaCache.objects.update_or_create(
            media_id=entry.media_id,
            media_type=entry.media_type,
            defaults={
                "genre_ids": details["genre_ids"],
                "top_cast": details["top_cast"],
                "original_language": details.get("original_language"),
                "release_year": details.get("release_year"),
                "runtime_minutes": details.get("runtime_minutes"),
                "not_found": details.get("not_found", False),
            },
        )
    except IntegrityError as e:
        # Only a lost race (another process inserted the row first) is read
        # back; anything else, a refused value say, is a bug and raises.
        if getattr(e.__cause__, "pgcode", None) != errorcodes.UNIQUE_VIOLATION:
            raise
        cached = TMDBMediaCache.objects.filter(
            media_id=entry.media_id, media_type=entry.media_type
        ).first()
        if cached is None:
            raise
    return cached
