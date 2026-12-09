## Why

A title the user started and gave up on has nowhere to go: marking it watched inflates Stats and seeds recommendations with something they didn't like; leaving it unmarked keeps it on the watchlist and lets For You suggest it again (ideas.md 47).

## What Changes

- A **Didn't finish** shelf: a new per-user collection of titles started and abandoned, with its own page (`/watched/didnt-finish`, linked from the Watched page with its count) using the shared filter bar, grid and cards, and a remove action.
- Movie and TV detail pages get a "Didn't finish" action beside Mark as Watched when the title isn't watched. Its dialog also offers to remove the title from the watchlist (checked when it is on it).
- A title is never both watched and on the shelf: marking a title watched (single, bulk or import) takes it off the shelf in the same transaction; putting a watched title on the shelf is refused.
- Recommendations: shelf titles are never recommended and never seed a section, whatever their rating; adding or removing a shelf title triggers a refresh like a rating write.
- Stats: shelf titles don't count as watched (no change to Stats' queries; documented).
- Like every collection: a limit (20,000), a create-only bulk endpoint, `didnt_finish.csv` in the backup (older backups import unchanged), and it joins "clear the whole library" and the Danger Zone's text.
- Not in this change: the "still watching?" prompt for stalled shows (idea 13), which becomes the natural second entry point once built.

## Capabilities

### New Capabilities
- `did-not-finish`: the shelf, its entry points, its relation to Watched, and its effect on recommendations.

### Modified Capabilities
- `data-backup`: the backup carries the shelf and restores it.
- `library-reset`: clearing the library clears the shelf.

## Impact

- Backend: new `AbandonedEntry` model (user, media id/type, title, poster, score, `abandoned_at`; `unique_together`, `(user, -abandoned_at, -id)` index) + migration; `abandoned_views.py` (list/create/delete/bulk), URLs, serializers, `library_limits` entry; `watched_views.py` and `bulk_import` watched path delete shelf rows for titles they add; `auth_views.clear_library` and `test_clear_library` pin; `recommendations.py` exclusion and seed filter through `SeedData`; `request_refresh` on shelf writes.
- Frontend: `useAbandoned` hook + context (inflight, guardedReload, session checks, `hasLoaded`), `DidNotFinishPage`, route + title, detail-page action and dialog, Watched page link, `backup.ts`/`csvParse.ts` for `didnt_finish.csv`, Danger Zone text, clear-library reload list, `mockAuthedBase`/`mock_base_django_routes` gain the new library load.
- CLAUDE.md: the collection list (limits, clear, backup) gains the shelf.
