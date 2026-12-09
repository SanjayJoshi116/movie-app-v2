## Why

A library row copies the title, poster and TMDB score at the moment it was added, and nothing ever updates them. A title added before release keeps score 0 and often no poster for good, and the watchlist's "TMDB Rating ↓" sort orders by those frozen scores (ideas.md 122, step 1). The detail page already loads the current values every time it opens, so the fix costs no TMDB call and no budget.

## What Changes

- When a movie or TV detail page loads a title the user has in their library (watchlist, watched, any list, or a rating), and the stored title, poster or score is out of date, the app updates the stored copies in one request.
- New endpoint `POST /api/library/snapshot/` updates every row the user has for one title (watchlist entry, watched entry, list items, rating title) in one statement per table. No signals fire and no recommendations refresh starts: none of these fields feed recommendations.
- A missing poster or blank title from TMDB never erases a stored one. A score moves only by a meaningful step (0.1) or from 0, so a detail visit doesn't write on every decimal wobble.
- The open library pages show the new values at once (each library hook applies the snapshot to its in-memory rows).
- The update is opportunistic: a failure is not shown to the user and changes nothing.
- Not in this change: step 2 of idea 122 (a paced background refresh of old rows under a `tmdb_budget` grant). It is built only if step 1 leaves too much stale.

## Capabilities

### New Capabilities
- `library-snapshots`: when and how the stored title, poster and score of a library title are brought up to date.

### Modified Capabilities

## Impact

- Backend: new `library_views.py` (or a view in an existing B3 module) with `library_snapshot`, its input serializer, URL in `urls.py`, tests.
- Frontend: `src/api/userApi.ts` (`refreshSnapshot`), a pure helper deciding "stale" (`src/utils/librarySnapshot.ts`), `applySnapshot` in `useWatchlist`, `useWatched`, `useLists`, `useRatings`, exposed through the existing contexts; `MovieDetails.tsx` and `TVShowDetails.tsx` call it once per load.
- e2e: the detail-page specs' base mocks gain the snapshot endpoint only where a library title is opened; `e2e/fixtures.ts` catch-all needs no change for pages that don't send it.
- No migration, no new dependency, no TMDB request.
