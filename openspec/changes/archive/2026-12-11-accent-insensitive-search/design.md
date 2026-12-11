## Context

Four places filter loaded items by typed text, each with `q = search.trim().toLowerCase()` and `title.toLowerCase().includes(q)`: `useLibraryFilters` (five pages), `RecommendationsPage`'s `toFilteredSections`, `CalendarPage`'s group filter and `AddToListModal`'s list filter. A library can hold 20,000 watched titles.

## Goals / Non-Goals

**Goals:** one folding rule used by every in-app filter; typing stays as fast as today on a 20,000-title library.

**Non-Goals:** fuzzy or typo-tolerant matching, transliteration across scripts (Cyrillic ↔ Latin, kana), word-order-free matching, server-side search.

## Decisions

- **`foldText(s)` = `s.normalize("NFD").replace(/\p{M}+/gu, "")`, then a small map for letters NFD leaves whole (ø æ œ ß ł đ ı and capitals), then `toLowerCase()`.** Covers the Latin-script titles where the miss happens. Alternative: `Intl.Collator(…, { sensitivity: "base" })` compares whole strings, not substrings, so it can't replace `includes`. Alternative: a library (e.g. `diacritics`) — rejected, ten lines don't need a dependency.
- **Fold each title once, in `foldText` itself.** A capped module-level cache (50,000 strings, emptied when full) means a keystroke folds only the query; titles already seen come back from the cache. Callers often pass inline `getTitle` lambdas, so a per-component `useMemo` over items would be rebuilt every render anyway. `matchesQuery(text, query)` (trim, fold both, `includes`) is the one helper the four call sites use.
- **Trim still happens first**, so the existing "surrounding whitespace" requirement holds.

## Risks / Trade-offs

- [`\p{M}` needs Unicode property escapes] → supported by every browser in the build's browserslist and by Node 22 under Jest; Babel leaves it as is for those targets.
- [ı → i folding could over-match Turkish text] → only makes a search broader, never hides a title.
