## 1. Shared pieces

- [x] 1.1 (test written, not run yet) `useLibraryFilters`: optional `getSearchText` (default `getTitle`); test
- [x] 1.2 (pagination tests not run yet) Extract `useLibraryPagination` (page/pageSize params, clamp once loaded, reset on filter change) from Watched/Watchlist; move both onto it; their pagination tests pass unchanged
- [x] 1.3 (already exposed through `useRatingsContext()`: `isLoading`, `hasLoaded`, `error`; no change) Ratings load state in the app context (`ratingsLoading`, `ratingsHasLoaded`) if not already exposed

## 2. Page

- [x] 2.1 `RatingsPage.tsx` at `/watched/ratings` (route in `App.tsx`, `usePageTitle("Ratings")`): rows with title link (`CardLink`-free plain `Link`), your score, TMDB score from loaded collections, rated date, review excerpt; CSS grid rows in `App.css` with a phone layout
- [x] 2.2 `FilterBar` with search (`id="ratings-search"`, `name`, `autoComplete="off"`), type filter, sorts (rated ↓/↑, score ↓/↑, title)
- [x] 2.3 Edit through `RatingModal`, Delete through `ConfirmIconButton`, success/error toasts after `await`
- [x] 2.4 Loading / `LoadError` / empty (rate queue or welcome link) / no-match states
- [x] 2.5 "Ratings (n)" link on the Watched page next to "Didn't finish"

## 3. Tests and docs

- [x] 3.1 (written: `RatingsPage.test.tsx`, navSection case; passed 2026-12-11) Jest: rated-only title listed, review search, unknown TMDB score, edit and delete success/failure, load states, nav highlight
- [x] 3.2 (written, passed 2026-12-11) E2E (TS) `e2e/ratings-page.spec.ts`: list, search by review, edit, delete; phone project has no horizontal overflow
- [x] 3.3 (typecheck and lint pass; passed 2026-12-11) `npm run typecheck`, `npm run lint`, changed Jest files
- [x] 3.4 README feature list; CLAUDE.md "Library pagination" (now `useLibraryPagination`, three callers) and "List-page filter bars" (`getSearchText`)
