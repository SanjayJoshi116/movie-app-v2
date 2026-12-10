## 1. Backend

- [x] 1.1 `TMDBMediaCache`: `original_language`, `release_year`, `not_found` + migration (add `release_year` to its constraints if `db-check-constraints` is in)
- [x] 1.2 `tmdb_client.parse_title_metadata(data, media_type)` (guarded genres, language `"??"`, year `-1`); `get_details_with_cast` returns language and year through it
- [x] 1.3 `media_cache.py`: `is_fresh`, `cached_rows`, `store_details` (moved from `recommendations`; 404 stores `not_found`); `recommendations` imports them
- [x] 1.4 `metadata_backfill.backfill_entries`: copy step from fresh rows with a language (settled = `not_found`, checked at `cached_at`, no grant); `fetch_entry_metadata` uses `get_details_with_cast`, and the calling thread stores both the entry and the cache row
- [x] 1.5 `_compute_personalized`: read `data.rows` before `backfill_entries`

## 2. Tests

- [x] 2.1 Copy: fresh row with language → no TMDB call, no grant, entry filled, `metadata_checked_at == cached_at`; stale or pre-change row (null language) → fetched
- [x] 2.2 Backfill fetch upserts the cache row (genres, cast, language, year); a following `_fill_media_cache` makes no call
- [x] 2.3 Cache 404 (`not_found`) copied → entry settled, `"??"`, `-1`; backfill 404 stores `not_found` row
- [x] 2.4 One refresh over N unfetched watched titles makes N detail requests and takes N grants
- [x] 2.5 Existing metadata_backfill, recommendations cache-fill and budget tests still pass (patch targets updated)
- [x] 2.6 Live TMDB check: `get_details_with_cast` shape now includes language and year (`test_tmdb_live.py`); run `RUN_LIVE_TMDB=1 pytest -m live_tmdb`

## 3. Docs

- [x] 3.1 CLAUDE.md "Upstream failures" bullet (backfill copies from `TMDBMediaCache`, one fetch fills both), `docs/ARCHITECTURE.md` rationale, ideas.md 156 status
- [x] 3.2 Run changed backend tests, `ruff check backend/`, `makemigrations --check --dry-run`
