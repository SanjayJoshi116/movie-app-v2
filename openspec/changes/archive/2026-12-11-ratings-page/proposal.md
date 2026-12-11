## Why

No page lists the user's ratings. A rating shows on its detail page, on a Watchlist card and in Stats' counts only, so titles rated but not watched (from the welcome page, the TMDB import, the rate page) can't be found in the library at all, and a review written months ago can't be looked up (ideas.md F3, idea 68).

## What Changes

- New page `/watched/ratings` ("Ratings"), reached from a link on the Watched page next to "Didn't finish". It sits under the Watched section, so the Watched nav entry stays highlighted, and it adds no nav entry (the sidebar has no height to spare at 1366×768).
- Every rating as a row: title (a link to its detail page), your score, TMDB's score when the library already knows it, the date rated, and the start of the review.
- Search over titles **and** review text, a type filter, and sorting by date rated, your score or title, through `FilterBar` + `useLibraryFilters` (state kept per tab like the other library pages).
- Per row: Edit opens the shared `RatingModal`, and Delete goes through `ConfirmIconButton`. Both use the existing rating writes, so TMDB sync, the recommendations refresh and the session rules are unchanged.
- Loading → `LoadError` → empty state → content, like every library page. Paginated with `?page`/`?pageSize` like Watched.
- `useLibraryFilters` gains an optional `getSearchText` accessor (default: the title), so a page can search more than the title without forking the hook.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `ratings`: a page lists, searches, edits and deletes every rating.

## Impact

- New `src/pages/RatingsPage.tsx` (+ tests), a route in `App.tsx`, a link on `WatchedPage.tsx`; `useLibraryFilters.ts` (`getSearchText`); the ratings context may need to expose `hasLoaded`/`isLoading` for ratings if it doesn't yet.
- No backend change: `GET /api/ratings/` is already loaded app-wide by `useRatings`.
- E2E: a new spec with ratings mocks (`paginated([...])`).
