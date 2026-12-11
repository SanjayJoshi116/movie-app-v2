## Why

Library search matches `toLowerCase().includes`, so "amelie" misses "Amélie", "pokemon" misses "Pokémon" and "bjork" misses "Björk". Users type without accents, especially on a phone keyboard, and conclude the title isn't in their library (ideas.md F2, idea 189).

## What Changes

- One `foldText()` util: Unicode-decompose, drop combining marks, lower-case, plus a short map for letters that don't decompose (ø, æ, œ, ß, ł, đ, ı).
- Applied to both the query and the titles in every in-app text filter: `useLibraryFilters` (Watched, Watchlist, list detail, Lists, Following), For You's filter (`RecommendationsPage`), the Release Calendar's filter (`CalendarPage`) and the Add to List picker's list-name search (`AddToListModal`).
- Titles are folded once per list change, not per keystroke.
- Server-side searches (TMDB search, People) are unchanged.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `library-filters`: library search ignores accents and letter case.

## Impact

- New `src/utils/foldText.ts` (+ tests); edits to `useLibraryFilters.ts`, `RecommendationsPage.tsx`, `CalendarPage.tsx`, `AddToListModal.tsx`.
- No backend, API or dependency change.
