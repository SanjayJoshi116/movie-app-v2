## 1. Reading and storing

- [x] 1.1 `models.py`: `TMDBMediaCache.runtime_minutes` (nullable, `>= 0` constraint in `Meta`), `WatchedEntry.runtime_checked`; migration; `makemigrations --check --dry-run` clean
- [x] 1.2 `tmdb_client.parse_title_metadata` returns `runtime_minutes` (0 when unusable), and the not-found details carry 0
- [x] 1.3 `media_cache.store_details` keeps it

## 2. Backfill

- [x] 2.1 `entry_needs_metadata` covers a blank runtime (unchecked, or checked 30 days ago, and not settled)
- [x] 2.2 `_entry_fields`, `_store`, `_copy_from_cache` and `STORED_FIELDS`: fill only a blank runtime, set `runtime_checked`, fetch when the cached row has no runtime answer
- [x] 2.3 Order: entries missing the basics before runtime-only ones
- [x] 2.4 `_run_backfill` runs up to 5 batches, stopping on a failure, an empty batch or a spent budget; update `recommendations.py` for the new return value

## 3. Stats

- [x] 3.1 `stats_views.py`: `runtimeMissing`; `StatsData` type; Stats mocks in `e2e/` (TypeScript and Python), checked by `test_e2e_mock_shapes`
- [x] 3.2 `StatsPage.tsx`: "N titles not counted" on Hours Watched, new tooltip text

## 4. Tests

- [x] 4.1 The same runtime cases in the backend parser's tests and in those of `prefillRuntime`: movie, show with and without `episode_run_time`, zero, null, wrong types
- [x] 4.2 Backfill: blank filled, typed value and typed 0 kept, 0 answer not refetched within 30 days and refetched after, settled title skipped, copy from a row with and without a runtime answer, second user filled without a request
- [x] 4.3 Run size: five batches at most, stops after a failed batch, stops at the budget; a refresh still fetches at most 100
- [x] 4.4 Stats: `runtimeMissing`, pending count includes runtimes; Jest for the card's text with and without missing runtimes
- [x] 4.5 `test_tmdb_live.test_metadata_backfill` asserts a runtime above 0 for the movie and the show; run `RUN_LIVE_TMDB=1 pytest -m live_tmdb -k metadata_backfill`

## 5. Docs and checks

- [x] 5.1 `CLAUDE.md` (Upstream failures bullet: runtimes, never overwritten), `CLAUDE_HISTORY.md`, `docs/ARCHITECTURE.md`, `CHANGELOG.md`, `title-metadata` spec Purpose, `ideas.md` 15
- [x] 5.2 Changed backend and Jest tests, `ruff check backend/`, `npm run typecheck`, `npm run lint`
