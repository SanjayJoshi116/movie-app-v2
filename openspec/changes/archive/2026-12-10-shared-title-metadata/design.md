## Context

Two fetchers per title:
- `metadata_backfill.fetch_entry_metadata`: `GET /{type}/{id}` → genres (guarded parse), `original_language` (`"??"` when missing), year from `release_date`/`first_air_date` (`-1` unknown); 404 → settled. Writes `WatchedEntry` through `_store`. Takes `tmdb_budget` grants; called by Stats (`request_backfill`) and synchronously by `_compute_personalized`.
- `recommendations._fetch_media_details` → `tmdb_client.get_details_with_cast`: same endpoint plus `append_to_response=credits|aggregate_credits` → `{genre_ids, top_cast}` (unguarded genre parse); 404 → empty row. Stored by `_store_media_cache` (`update_or_create`), filled by `_fill_media_cache` via `SeedData.rows`, fresh for `CACHE_TTL_DAYS` (7, in `models.py`).

In `compute_and_save`, For You reads `data.rows` before `_compute_personalized` calls `backfill_entries`, but nothing guarantees that order.

## Goals / Non-Goals

**Goals:** one request per title for both consumers; fewer budget grants; no behaviour change in what is stored on `WatchedEntry`.

**Non-Goals:** moving metadata off `WatchedEntry`; sharing anything per user; changing caps, TTLs or the budget size; rated-only seeds (they read the cache already).

## Decisions

- **Cache columns.** `original_language = CharField(10, null)`, `release_year = IntegerField(null)`, `not_found = BooleanField(default=False)`. Null language marks a row stored before this change: never copied, refreshed on its normal schedule. A 404 stores `not_found=True`, `"??"`, `-1`, empty genres and cast.
- **One parser.** Move the year/genre/language parse into `tmdb_client` (`parse_title_metadata(data, media_type)`), used by `get_details_with_cast` (now also returning `original_language`, `release_year`) and by the backfill. This also gives the cache fill the backfill's guarded genre parse.
- **Backfill copy step.** In `backfill_entries`, after picking `needing` (all of them, before backoff and caps), `media_cache.cached_rows` reads the cache rows for those titles in one chunked query. A row is usable when fresh (`cached_at` within `CACHE_TTL_DAYS`) and `original_language` is not null. Copy through `_store` with `settled=row.not_found` and `metadata_checked_at=row.cached_at` (so the 30-day recheck counts from the real fetch). Copied entries leave `needing`; the rest go to backoff/cap/budget as today. Copy failures (DB error) mark the entry failed as `_store` does.
- **Backfill fetch writes the cache.** `fetch_entry_metadata` calls `get_details_with_cast` instead of `_get` (one request, credits appended: same cost as today's plain call). Its result carries both halves; on the calling thread `backfill_entries` stores the entry and upserts the cache row with the same helper the recommendations fill uses. To share that helper without the import cycle (`recommendations` imports `metadata_backfill`), a new `media_cache.py` holds `is_fresh`, `cached_rows` and `store_details`, moved out of `recommendations` and imported by both.
- **Order inside a refresh.** `_compute_personalized` touches `data.rows` before `backfill_entries(watched)`, so the cache fill (one cap, one grant) runs first and the backfill copies. Rows are only for seeds; every watched entry is a seed, so every watched title the fill reached is copyable.
- **Not-found settles from the cache.** A watched 404 settles forever today; a cache 404 lasts `CACHE_TTL_DAYS`. Copying `not_found` settles the entry; the cache row itself keeps its TTL. Same end state as today's own fetch.
- **Budget.** Copy takes no grant. The backfill's own fetch takes one grant and now also fills the cache, which the next refresh doesn't spend again.

## Risks / Trade-offs

- [Credits appended to every backfill fetch make the answer bigger] → one TMDB request either way; the response is parsed and dropped, only 3 cast names kept.
- [Copied metadata up to 7 days old] → genres and language don't change; year changes only for unreleased titles, which the 30-day recheck from `cached_at` still covers.
- [A stale `prune_media_cache` deleting rows the backfill would copy] → prune only drops rows no seed uses; watched titles are seeds.

## Migration Plan

Additive migration (three nullable/defaulted columns). Old rows refresh into the new columns over `CACHE_TTL_DAYS`. Rollback: drop the columns.
