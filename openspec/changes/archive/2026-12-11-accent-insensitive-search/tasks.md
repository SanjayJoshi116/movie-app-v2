## 1. Util

- [x] 1.1 `src/utils/foldText.ts`: NFD + strip marks + map (ø æ œ ß ł đ ı, both cases) + lower-case
- [x] 1.2 (written, passed 2026-12-11) `foldText.test.ts`: Amélie, Pokémon, Björk, Søstrene, Straße, Łódź, already-plain text unchanged, accented query matches accented title, `amelia` doesn't match `Amélie`

## 2. Call sites

- [x] 2.1 `useLibraryFilters`: titles folded once each (cached in `foldText`), fold the trimmed query, match with `includes`
- [x] 2.2 `RecommendationsPage` filter, `CalendarPage` filter, `AddToListModal` list search through `foldText`
- [x] 2.3 (written for useLibraryFilters and For You, passed 2026-12-11; Calendar and the picker have no search tests to extend, their path is the same `matchesQuery`) Extend `useLibraryFilters` tests and the For You / Calendar / picker tests that cover search with one accent case each

## 3. Verify and docs

- [x] 3.1 `npm run typecheck`, `npm run lint`, the changed Jest files (passed 2026-12-11)
- [x] 3.2 CLAUDE.md "List-page filter bars" bullet: searches go through `foldText`
