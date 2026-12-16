"""Fill per-entry TMDB metadata (genres, original language, release year, runtime)
on WatchedEntry rows.

One path for stats (fire-and-forget, `request_backfill`) and personalized
recommendations (synchronous, `backfill_entries`). Before this, genres were only
filled inside `_compute_personalized` (which skips users with <3 titles), and
`/stats` started its own 20-worker thread on every request with no dedupe and
retried failed rows forever.

A title TMDB reports as not found is marked `WatchedEntry.metadata_settled` in
the DB, so no worker or restart fetches it again. One TMDB lists without genres
(often not released yet) isn't settled: it's fetched again
METADATA_RECHECK_DAYS after `metadata_checked_at`. Transient-failure backoff is in-process, like recommendations'
`_computing_users`: a restart or another gunicorn worker costs at most one
extra fetch per title. One `backfill_entries` call fetches at most
MAX_PER_RUN titles; a background run from Stats makes up to
MAX_BATCHES_PER_RUN of them and stops at the first failure, so an outage ends
it after one batch. The next run picks up the rest.

A runtime is filled only where the watch has none (library-runtimes): one the
user entered, 0 included, is never changed. When TMDB has none the watch stays
blank and `runtime_checked` records that it was asked, rechecked like genres.

A fresh TMDBMediaCache row with language, year and a runtime answer fills an
entry without a TMDB request or a budget grant, and the backfill's own fetch
makes the cache fill's request and stores both (shared-title-metadata,
media_cache.py), so one fetch per title serves Stats and recommendations.
"""
import logging
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from typing import NamedTuple

from django.db import Error as DBError
from django.db import connection
from django.utils import timezone

from . import media_cache, tmdb_budget, tmdb_client
from .models import WatchedEntry

logger = logging.getLogger(__name__)

MAX_WORKERS = 5
MAX_PER_RUN = 100
MAX_BATCHES_PER_RUN = 5  # background runs only, so up to 500 titles
# At most this many background backfills run at once per process; the rest
# wait (holding no DB connection) and run after. Single-flight per user alone
# let a burst of Stats visits start one thread, pool and connection each.
MAX_CONCURRENT_BACKFILLS = 2
BACKOFF_SECONDS = 60 * 60
METADATA_RECHECK_DAYS = 30
MAX_FAILED_TRACKED = 10_000
# Kept for older readers and tests; the markers live in tmdb_client.
UNKNOWN_LANGUAGE = tmdb_client.UNKNOWN_LANGUAGE
UNKNOWN_YEAR = tmdb_client.UNKNOWN_YEAR
ENTRY_FIELDS = ("genre_ids", "original_language", "release_year")
STORED_FIELDS = (*ENTRY_FIELDS, "runtime_minutes", "runtime_checked", "metadata_settled", "metadata_checked_at")

_lock = threading.Lock()
_running = set()  # user ids with a backfill thread in flight
_backfill_slots = threading.BoundedSemaphore(MAX_CONCURRENT_BACKFILLS)
_failed_lock = threading.Lock()  # fetch workers record failures concurrently
_failed_at = {}  # entry pk -> monotonic time of the last transient failure


class BackfillResult(NamedTuple):
    """What one `backfill_entries` call did. Read the fields: the tuple itself
    is always truthy."""

    complete: bool = True  # no fetch or store failed
    fetched: int = 0  # titles asked from TMDB


def _recheck_due(entry):
    checked = entry.metadata_checked_at
    return checked is None or timezone.now() - checked >= timedelta(days=METADATA_RECHECK_DAYS)


def _needs_basics(entry):
    """Genres, language or year are missing and worth asking for."""
    if entry.original_language is None or entry.release_year is None:
        return True
    if entry.metadata_settled or entry.genre_ids:
        return False
    # Genre-less but not settled: never checked, or due for a recheck.
    return _recheck_due(entry)


def _needs_runtime(entry):
    if entry.runtime_minutes is not None or entry.metadata_settled:
        return False
    return not entry.runtime_checked or _recheck_due(entry)


def entry_needs_metadata(entry):
    return _needs_basics(entry) or _needs_runtime(entry)


def _in_backoff(entry):
    failed = _failed_at.get(entry.pk)
    return failed is not None and time.monotonic() - failed < BACKOFF_SECONDS


def _mark_failed(pk):
    """Record a transient failure, keeping the map bounded."""
    now = time.monotonic()
    with _failed_lock:
        if len(_failed_at) >= MAX_FAILED_TRACKED:
            for key in [k for k, t in _failed_at.items() if now - t >= BACKOFF_SECONDS]:
                del _failed_at[key]
            if len(_failed_at) >= MAX_FAILED_TRACKED:
                for key in sorted(_failed_at, key=_failed_at.get)[: len(_failed_at) - MAX_FAILED_TRACKED + 1]:
                    del _failed_at[key]
        _failed_at[pk] = now


def fetch_entry_metadata(entry):
    """Fetch one entry's title details from TMDB (no DB access, safe in a worker thread).

    The same request as the title-details cache fill (shared-title-metadata),
    so the answer fills both. Returns the details (a 404 as `not_found`, which
    settles the title), or None on a transient failure (the entry is then put
    in backoff).
    """
    try:
        return tmdb_client.fetch_title_details(entry.media_id, entry.media_type)
    except tmdb_client.DETAILS_ERRORS as e:
        # The type only: the error's text carries the request URL (api_key).
        logger.warning("Metadata fetch failed for WatchedEntry %s: %s", entry.pk, type(e).__name__)
        _mark_failed(entry.pk)
        return None


def _entry_fields(entry, details, checked_at):
    """The fields an answer changes on `entry`."""
    not_found = details.get("not_found", False)
    # Only a 404 settles a title; no genres yet is rechecked later.
    fields = {
        "metadata_settled": not_found,
        "metadata_checked_at": checked_at,
        # A null runtime is a cache row from before it was kept: no answer.
        "runtime_checked": not_found or details.get("runtime_minutes") is not None,
    }
    # A title asked only for its runtime keeps the genres, language and year it
    # has: TMDB may have dropped it since, and that answer would blank them.
    if _needs_basics(entry):
        fields.update({name: details[name] for name in ENTRY_FIELDS})
    elif not entry.genre_ids and details.get("genre_ids"):
        # Genre-less and not due for its recheck, but the genres are here now.
        fields["genre_ids"] = details["genre_ids"]
    if entry.runtime_minutes is None and details.get("runtime_minutes"):
        fields["runtime_minutes"] = details["runtime_minutes"]
    return fields


def _store(entry, details):
    """Write fetched metadata onto the row and the in-memory entry. Returns
    whether it was stored."""
    fields = _entry_fields(entry, details, timezone.now())
    try:
        WatchedEntry.objects.filter(pk=entry.pk).update(**fields)
    except DBError:
        logger.exception("Failed to store metadata for WatchedEntry %s", entry.pk)
        _mark_failed(entry.pk)
        return False
    for name, value in fields.items():
        setattr(entry, name, value)
    with _failed_lock:
        _failed_at.pop(entry.pk, None)
    return True


def backfill_entries(entries, rows=None, runtimes=True):
    """Synchronously fill up to MAX_PER_RUN entries that need metadata and
    aren't in backoff: titles missing genres, language or year before those
    missing only a runtime, each newest watch first.

    Entries with a fresh title-details row are copied from it first (no TMDB
    call, no budget); `rows` is that lookup when the caller already has it
    (a recommendations refresh's SeedData.rows), else it is read here.
    `runtimes=False` leaves out titles missing only a runtime: recommendations
    don't read it, so a refresh mustn't wait for those fetches.

    TMDB fetches run in a small pool; DB writes stay on the calling thread so
    the workers never open (and leak) their own DB connections. Entries are
    updated in place.

    Returns a BackfillResult; `complete` is False when a fetch or store failed
    in this run. Titles skipped while in backoff from an earlier failure, or
    left for a later run by the MAX_PER_RUN cap or the user's daily title
    budget (tmdb_budget), don't count: an old failure must not make this run's
    result look like an outage (recommendations mark the compute as failed).
    """
    needs = entry_needs_metadata if runtimes else _needs_basics
    needing, complete = _copy_from_cache([e for e in entries if needs(e)], rows, runtimes)
    candidates = [e for e in needing if not _in_backoff(e)]
    candidates.sort(key=lambda e: (_needs_basics(e), e.watched_at, e.pk), reverse=True)
    todo = candidates[:MAX_PER_RUN]
    if todo:
        todo = todo[:tmdb_budget.take(todo[0].user_id, len(todo))]
    if not todo:
        return BackfillResult(complete=complete)
    with ThreadPoolExecutor(max_workers=MAX_WORKERS) as ex:
        results = list(ex.map(fetch_entry_metadata, todo))
    for entry, details in zip(todo, results, strict=True):
        if details is None or not _store(entry, details):
            complete = False
        if details is not None:
            _store_cache_row(entry, details)
    return BackfillResult(complete, len(todo))


COPY_BATCH = 500


def _copy_from_cache(needing, rows=None, runtimes=True):
    """Fill entries from fresh title-details rows that carry language and year,
    and a runtime answer when the entry lacks one (shared-title-metadata): no
    TMDB request, no budget grant, one batched write. The entry counts as
    checked when the row was fetched, so its recheck runs from then. With
    `runtimes=False` a row without a runtime answer is copied too, and the
    runtime stays to be asked for.

    Returns `(still_needing, complete)`, complete False when the write failed.
    """
    if not needing:
        return needing, True
    if rows is None:
        rows = media_cache.cached_rows(needing)
    left, copied, previous = [], [], []
    for entry in needing:
        row = rows.get((entry.media_id, entry.media_type))
        # A null language or runtime is a row from before those columns: fetch
        # instead (a title gone from TMDB has no runtime to ask for).
        if (
            not media_cache.is_fresh(row)
            or row.original_language is None
            or (runtimes and row.runtime_minutes is None and not row.not_found and _needs_runtime(entry))
        ):
            left.append(entry)
            continue
        fields = _entry_fields(
            entry,
            {"genre_ids": row.genre_ids, "original_language": row.original_language,
             "release_year": row.release_year, "runtime_minutes": row.runtime_minutes, "not_found": row.not_found},
            row.cached_at,
        )
        # bulk_update writes the in-memory values; kept to undo a failed write.
        previous.append({name: getattr(entry, name) for name in STORED_FIELDS})
        for name, value in fields.items():
            setattr(entry, name, value)
        copied.append(entry)
    if not copied:
        return left, True
    try:
        WatchedEntry.objects.bulk_update(copied, STORED_FIELDS, batch_size=COPY_BATCH)
    except DBError:
        # Nothing stored: the entries read as before, and the next run copies
        # them again (the copy ignores fetch backoff, so none is set).
        logger.exception("Failed to copy cached metadata onto %s watched entries", len(copied))
        for entry, before in zip(copied, previous, strict=True):
            for name, value in before.items():
                setattr(entry, name, value)
        return left, False
    with _failed_lock:
        for entry in copied:
            _failed_at.pop(entry.pk, None)
    return left, True


def _store_cache_row(entry, details):
    """Upsert the title-details row from the backfill's own fetch, so the next
    recommendations fill doesn't fetch the title again. Best effort: the
    entry's metadata is already stored."""
    try:
        media_cache.store_details(entry, details, None)
    except DBError:
        logger.exception("Failed to cache title details for WatchedEntry %s", entry.pk)


def _run_backfill(user_id):
    """Thread target: up to MAX_BATCHES_PER_RUN batches, ending early when one
    failed or had nothing to fetch (all filled, or the day's budget is spent).
    Waits for a slot before touching the DB, so a waiting backfill holds no
    connection. The synchronous backfill inside a recommendation refresh
    doesn't take a slot: refreshes have their own cap."""
    try:
        with _backfill_slots:
            try:
                # Filled in place, so each batch carries on from the last.
                entries = list(WatchedEntry.objects.filter(user_id=user_id))
                # Read once: the first batch copies all the cache can give.
                rows = media_cache.cached_rows([e for e in entries if entry_needs_metadata(e)])
                for _ in range(MAX_BATCHES_PER_RUN):
                    result = backfill_entries(entries, rows=rows)
                    if not result.complete or not result.fetched:
                        break
            except DBError:
                logger.exception("Metadata backfill failed to load entries for user %s", user_id)
    finally:
        connection.close()  # this thread's own connection
        with _lock:
            _running.discard(user_id)


def request_backfill(user_id):
    """Start a background backfill for user_id unless one is already running."""
    with _lock:
        if user_id in _running:
            return
        _running.add(user_id)
    try:
        threading.Thread(target=_run_backfill, args=(user_id,), daemon=True).start()
    except RuntimeError:
        # Can't start a thread (exhaustion): release the user, or no backfill
        # runs for them again in this process.
        logger.exception("Could not start a metadata backfill for user %s", user_id)
        with _lock:
            _running.discard(user_id)
