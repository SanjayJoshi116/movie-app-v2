## 1. Backend

- [x] 1.1 `BulkRemoveSerializer` (list of MediaIdentityMixin items, max 500)
- [x] 1.2 `POST /watchlist/bulk-remove/`, `/watched/bulk-remove/` (raw delete + one `schedule_refresh`), `/lists/<id>/items/bulk-remove/` (404 for another user's list); answer `{removed}`
- [x] 1.3 Tests: scoped to user/list, unknown titles ignored, 400s, 500 cap, one refresh per watched request, nothing references `WatchedEntry` pin still holds

## 2. Hooks and API

- [x] 2.1 `bulkRemove(kind, keys, { guard })` in `userApi.ts`, chunked by 500
- [x] 2.2 `removeMany` in `useWatchlist`, `useWatched`, `useLists` under `runExclusive` (lists per group), local apply per chunk, session checks; tests for ordering with a queued add
- [x] 2.3 `useSelection(visibleKeys)` hook with range select and reset on key-set change; unit tests

## 3. UI

- [x] 3.1 `LibraryItemCard` select props (checkbox outside the poster link, actions hidden in select mode)
- [x] 3.2 `SelectionBar` (count, select all on page, actions, Done; Escape leaves)
- [x] 3.3 Wire select mode into WatchlistPage, WatchedPage, ListDetailPage
- [x] 3.4 Remove action with confirm naming the count; results via toast
- [x] 3.5 `BulkAddToListDialog` over the shared list helper (create if list-tools hasn't landed)
- [x] 3.6 `BulkMarkWatchedDialog`: paced runtime lookup with `prefillRuntime`, progress, held, sessionGuard, `bulkImport("watched")`, watched reload, summary (added, already watched, no runtime)

## 4. Tests and docs

- [x] 4.1 Jest: selection, remove, add to list, bulk mark watched (incl. lookup failure and sign-out)
- [x] 4.2 TS e2e: select + remove on Watchlist, select + mark watched; mocks for bulk-remove endpoints
- [x] 4.3 CLAUDE.md: Mark as Watched bulk exception, bulk-remove endpoints and `removeMany` under `runExclusive`; ideas.md 118 status
- [x] 4.4 Run typecheck, lint, Jest (changed test files), backend pytest + ruff
- [x] 4.5 Touched e2e specs: run by CI, not locally
