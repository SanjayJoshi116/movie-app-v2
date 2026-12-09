## Context

`createList` (useLists) creates one list; `bulkAddListItems(listId, entries, { guard })` posts chunks of ≤500 entries / ≤2 MB to `/lists/<id>/items/bulk/` and returns `{added, skipped, ignored, overLimit, failed}` without throwing for a refused chunk. Item order in a list is `added_at` desc; the backup restore already sends undated rows in reverse file order so a list shows file order. The 200-list limit is checked by `POST /lists/` (400 naming the limit), the 2,000-item limit by the bulk endpoint (`overLimit`). Movie details carry `belongs_to_collection` (`trim_detail` keeps it).

## Goals / Non-Goals

**Goals:** four tools on one shared helper; honest counts; no new endpoint.

**Non-Goals:** company/keyword lists (idea 202); a server-side copy or merge endpoint; moving items (merge copies; delete is the separate option); TV "collections" (TMDB has none).

## Decisions

- **One helper, `saveTitlesAsList({ name, description, titles, guard })`** in `src/utils/listTools.ts`: create (or take an existing target for merge), then `bulkAddListItems` with entries in reverse display order and no `addedAt`, so the server's insert order matches display order (same trick as the list import). Returns the list plus the bulk result. All four tools call it; the dialogs only differ in where titles come from. Alternative (a `POST /lists/<id>/copy/` endpoint) would be faster for huge lists but is new server surface for something the bulk path already does within limits.
- **Duplicate keeps the original `addedAt`s** instead of reverse order: entries carry each item's `addedAt`, so the copy's order and dates match. Merge sends no dates (the target's "added" time is now).
- **Merge's delete option** runs `deleteList(source)` only when `added + skipped === source.items.length` (no `overLimit`, no `failed`). Picker excludes the source list itself.
- **Save as list takes the page's full filtered + sorted array** from `useLibraryFilters` (before pagination slicing), so it is what the user sees across pages. Watchlist's watched-status `extraFilter` is part of that array. Watched entries map to list entries with title, poster, score.
- **Collection**: `fetchCollection(id)` in `src/api/tmdb.ts` through `sharedGet` (`/collection/{id}`, cached 6 h by the proxy's default lifetime). Parts go through `resultsOf`-style guards (`arrayOr(data.parts)`, int ids, `title` non-blank or `mediaLabel`), sorted by `release_date` ascending with blank dates last. No new external origin, so no CSP change.
- **Holding and session**: the dialogs follow the import dialogs' rule (no close while running) and take a `sessionGuard()` at start; `SessionEndedError` ends the run silently. After a run, `reloadLists()` so counts and order come from the server.
- **Summary text** reuses `notAddedParts()` (`importSummary.ts`) for over-limit/failed parts, so wording matches the imports.

## Risks / Trade-offs

- [Create succeeds, bulk add fails → a partial or empty list] → kept and named in the message; the user can retry with Merge. Rolling back by deleting would hide what happened.
- [A 2,500-title Save as list silently picks "the first 2,000"] → the summary states the number that didn't fit and the limit; the order is the view's order, so the kept ones are the top of the view.
- [Duplicate name collisions] → list names aren't unique; "(copy)" is a hint, not a key.
