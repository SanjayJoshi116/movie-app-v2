## 1. Shared helper

- [x] 1.1 `src/utils/listTools.ts`: `saveTitlesAsList` (create or target, reverse-order entries, `bulkAddListItems` with guard) and a summary builder over `notAddedParts()`; unit tests for order, counts, failed-after-create
- [x] 1.2 `SaveAsListDialog` component: name (+ description), holds while running, sessionGuard, result summary

## 2. List page tools

- [x] 2.1 ListDetailPage: Duplicate (keeps `addedAt`s, opens the copy)
- [x] 2.2 ListDetailPage: Merge into… (target picker without the source, delete-source option off by default, delete only when every title is in)
- [x] 2.3 `reloadLists()` after each run; 200-list limit message surfaced

## 3. Library views and collections

- [x] 3.1 WatchedPage and WatchlistPage: "Save as list" over the full filtered + sorted array, disabled when empty
- [x] 3.2 `fetchCollection(id)` in `src/api/tmdb.ts` via `sharedGet`, guarded parts, release-date order
- [x] 3.3 MovieDetails: "Save collection as list" when `belongs_to_collection` is set; error path creates nothing
- [x] 3.4 Live TMDB shape check for `/collection/{id}` in `test_tmdb_live.py`
- [x] 3.5 Run `RUN_LIVE_TMDB=1 pytest -m live_tmdb` (collection check)

## 4. Tests and docs

- [x] 4.1 Jest: each tool's flow (success, overlap, over-limit, failure after create, sign-out mid-run)
- [x] 4.2 TS e2e: duplicate a list, save a filtered Watched view, save a collection (mocked `/api/tmdb/collection/**`)
- [x] 4.3 CLAUDE.md: list tools go through `saveTitlesAsList`, never per-item POSTs; ideas.md 123 and 48 status
- [x] 4.4 Run typecheck, lint, Jest (changed test files)
- [x] 4.5 Touched e2e specs: run by CI, not locally
