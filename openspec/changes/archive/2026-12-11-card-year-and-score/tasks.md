## 1. Data

- [x] 1.1 `MediaSummary.year: string | null`, set in `toMediaSummary` from `release_date` / `first_air_date` with `/^\d{4}/`, never through `Date`. Tests: normal date, blank, missing, malformed, `yyyy-01-01`.
- [x] 1.2 Check every `toMediaSummary` caller and `MediaSummary` literal in tests and e2e types compiles (`npm run typecheck`).

## 2. Card

- [x] 2.1 `MediaCard`: meta line under the title (caption size, secondary token color, `·` between parts, a non-breaking space when empty), the "You N" mark from `useRatingsContext().get(id, type)` in `.accent-figure`, named "Your rating: N".
- [x] 2.2 `MediaCard.test.tsx`: year shown/absent, "You 8" shown with its accessible name, absent when unrated, updates when the rating changes, the empty line still renders.
- [x] 2.3 Add the ratings context mock wherever a page test renders real `MediaCard`s and now fails without it. (Not needed: `MediaCard` reads the ratings context optionally, see design decision 3.)

## 3. Checks

- [x] 3.1 `npm run typecheck`, `npm run lint`, and the Jest tests of the changed files.
- [x] 3.2 See it running at 360px, 768px and desktop in both themes (`/movies`, `/search?q=dune`): year and mark readable, rows equal height, no overflow. Then delete the throwaway verify script.
