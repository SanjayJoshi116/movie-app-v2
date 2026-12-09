## Why

Watched, Watchlist and list pages act on one card at a time, and the only bulk writes are add (imports) and clear-all. Tidying up after an import, or moving a batch of watchlist titles to Watched or into a list, is one click (and often one dialog) per title (ideas.md 118).

## What Changes

- A **Select** mode on the Watched, Watchlist and list detail pages: a checkbox on each card, shift-click to select a range in display order, "Select all on this page", a count, and Escape or Done to leave.
- Actions on the selection:
  - **Add to list** (all three pages): pick or create a list, added through the existing bulk list endpoint with its limit report.
  - **Mark watched** (Watchlist): one dialog for the whole selection. It looks up each title's runtime at a paced rate (as imports look up posters), shows progress, holds while running, and writes through the existing watched bulk endpoint, so Stats keeps real runtimes. Platform is left empty.
  - **Remove** (all three pages, confirmed with the count).
- New bulk-remove endpoints per collection (`/watchlist/bulk-remove/`, `/watched/bulk-remove/`, `/lists/<id>/items/bulk-remove/`): up to 500 titles per request, one statement, and for Watched one recommendations refresh per request instead of one per row.
- Bulk removes run exclusively against that collection's per-item writes, like a clear.

## Capabilities

### New Capabilities
- `library-bulk-actions`: selecting several library titles and acting on them at once.

### Modified Capabilities
- `mark-watched`: marking several titles watched at once is allowed without the single-title dialog, with runtimes looked up per title.

## Impact

- Backend: `watchlist_views.py`, `watched_views.py`, `lists_views.py` (bulk-remove views), a `BulkRemoveSerializer`, `urls.py`, tests (incl. one refresh per watched request).
- Frontend: `LibraryItemCard.tsx` (optional select checkbox), a `useSelection` hook (range, page scope, reset on filter change), a `SelectionBar` component, `BulkMarkWatchedDialog`, `BulkAddToListDialog` (shares list-tools' helper if that change landed first), `removeMany` in `useWatchlist`/`useWatched`/`useLists` under `runExclusive`, `userApi` bulk-remove helper (chunks of 500).
- e2e: selection flows on Watchlist and Watched; mocks for the new endpoints.
- CLAUDE.md: the "Mark as Watched" convention gains the bulk exception.
