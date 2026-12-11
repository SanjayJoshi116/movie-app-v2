## Context

`useRatings` loads every rating into a `RatingsMap` (`titleKey` → `{ id, type, title, userRating, review, ratedAt }`), exposed through the app context as `allRatings`, `setRating`, `removeRating`, `ratingsError`. `RatingEntry` stores no poster and no TMDB score. Library pages share `FilterBar`, `useLibraryFilters` (search on the title only), the `?page`/`?pageSize` pagination of Watched/Watchlist, `LoadError`, `ConfirmIconButton` and `RatingModal` (`src/components/watchlist/RatingModal.tsx`). `navSection` already treats `/watched/*` as the Watched entry (`/watched/rate`, `/watched/didnt-finish`).

## Goals / Non-Goals

**Goals:** see, search, edit and delete every rating in one place, with no new request.

**Non-Goals:** posters (a lookup per row; the library collections already show posters for watched/watchlist titles), bulk rating edits, notes (idea 6), a nav entry.

## Decisions

- **`/watched/ratings`, not `/ratings`.** Under `/watched` the nav highlight comes for free and the page sits beside its siblings (rate queue, Didn't finish). The link on the Watched page reads "Ratings (n)".
- **Rows, not an antd `Table`.** `Table`'s responsive columns are driven by JS breakpoints, which the app avoids (CSS-only tiers). A `List` of rows with a CSS grid (title / scores / date / actions) that drops the review excerpt and date to a second line below 768 px reads on a phone without horizontal scroll.
- **TMDB score from what's loaded.** A `Map` from `titleKey` to `voteAverage`, built from watched, watchlist and the Didn't finish shelf (in that order; the first positive score wins). Absent → "—". No TMDB call.
- **`useLibraryFilters({ getSearchText })`.** Optional; defaults to `getTitle`. The Ratings page passes `r => r.title + "\n" + r.review`. Sorting stays on the page's `sortFns`. Ratings use `getType: mediaTypeOf`.
- **Pagination like Watched** (`PAGE_SIZES`, `parseIntParam`, clamp once loaded, reset on filter change). Watched and Watchlist duplicate it; CLAUDE.md says a third caller is the point to extract a shared hook, so this change extracts `useLibraryPagination` and moves all three onto it.
- **Writes through the context.** Edit → `setRating(id, type, title, score, review)`, Delete → `removeRating`, with `try { await …; showSuccess } catch { showError(getApiError(…)) }`. Per-title deduping is already in `useRatings`' inflight slots.
- **Load states.** If the context doesn't expose ratings' `hasLoaded`/`isLoading`, add `ratingsLoading`/`ratingsHasLoaded` to it, mirroring watched/watchlist. The empty state links to `/watched/rate` when `countUnrated(...) > 0`, else `/welcome`.
- **Title text** through `mediaLabel(title, id)` (a bulk import can store a blank title); the rated date through `formatDateInTz(ratedAt)` (the device's day; `formatDateDMY` would show the UTC day of the instant, which the user-local-dates rule forbids).

## Risks / Trade-offs

- [Pagination extraction touches two working pages] → their pagination tests (`WatchlistPagination`, Watched's) run unchanged against the hook; extract first, then build the page on it.
- [Review search over 20,000 ratings] → `includes` over a few MB of text per keystroke is fast enough; once `accent-insensitive-search` lands, the search text is folded once per list change like titles.
