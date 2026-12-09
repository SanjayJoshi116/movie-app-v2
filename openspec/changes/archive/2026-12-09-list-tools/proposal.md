## Why

Lists can only be filled one title at a time through Add to List, or from a CSV. Copying a list, folding two lists together, keeping a filtered library view ("Watched, rated 9+") or saving a movie series as a list all mean dozens of clicks, even though the bulk list endpoint (`bulkAddListItems`) already does the work in one request per 500 titles (ideas.md 123 and 48).

## What Changes

- **Duplicate a list**: from the list page, creates "<name> (copy)" with the same description and the same items in the same order.
- **Merge into another list**: from the list page, adds this list's items to a list the user picks; titles already there are skipped. An option deletes the source list afterwards, only when every title made it in.
- **Save as list** on the Watched and Watchlist pages: saves every title the current search, type filter and sort select (all pages, not only the visible one) as a new list, in that order.
- **Save collection as list** on a movie's detail page when it belongs to a TMDB collection: one `/collection/{id}` call through the proxy, parts in release order, as a new list named after the collection. Company and keyword lists wait for their browse pages (idea 202).
- Every tool reports what happened through the bulk result: added, already there, and over the 2,000-item or 200-list limit. A tool never claims success for titles that didn't fit.
- No new endpoint or storage: list creation and the existing bulk list endpoint only.

## Capabilities

### New Capabilities

### Modified Capabilities
- `user-lists`: adds requirements for duplicating, merging, saving a filtered library view and saving a TMDB collection as a list.

## Impact

- Frontend: `ListDetailPage.tsx` (Duplicate, Merge into…), `WatchedPage.tsx` and `WatchlistPage.tsx` (Save as list), `MovieDetails.tsx` (Save collection as list), a shared `src/utils/listTools.ts` (create + bulk add + summary), a `SaveAsListDialog` component, `useLists` (`reloadLists` after a tool), `src/api/tmdb.ts` (`fetchCollection` through `sharedGet`).
- Backend: none, except a live TMDB shape check for `/collection/{id}` in `test_tmdb_live.py` (a new TMDB read).
- e2e: mocks for `/api/tmdb/collection/**` and the bulk list endpoint in the touched specs.
