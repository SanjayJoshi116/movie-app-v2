## Context

The Watched page exports its own CSV (`handleExport` → `downloadCSV` → `buildCSVString`, which prepends a UTF-8 BOM and prefixes `'` to cells starting with `= + - @ tab CR '`). Watched entries carry `watchedAt`, `watchedTz` and `releaseYear`; ratings (`allRatings`, keyed by `titleKey`) carry `userRating` (0.5–10, half steps) and `review`. `formatDateInTz` gives `dd-mm-yyyy` of an instant in a zone (device fallback). The header row already wraps on phones (`ec1c220`), with Export, Save as list and Select in it.

## Goals / Non-Goals

**Goals:** a file Letterboxd's importer (letterboxd.com/import) matches by TMDB id, with diary dates on the right day and ratings on its scale.

**Non-Goals:** series; rewatches (one watch per title is stored); tags, lists or the watchlist (Letterboxd has separate watchlist import; a later idea if asked); an Export All entry.

## Decisions

- **Columns `tmdbID,Title,Year,WatchedDate,Rating10,Review`.** Letterboxd matches on `tmdbID` first, so a title's escape prefix can't mismatch a film; `Title`/`Year` are for its review screen. `Rating10` (whole 1–10) rather than `Rating` (0.5–5 stars): same resolution, and the conversion is one `Math.round` clamped to 1–10 (0.5 → 1, 7.5 → 8).
- **Rated-only movies included** with an empty `WatchedDate`: Letterboxd then records the film as watched and rated without a diary entry, which matches what a rating means. Ordered: watched rows newest first (the page's order), then rated-only rows by rating date.
- **Day through a new `isoDateInTz(iso, tz)`** beside `formatDateInTz`, sharing its `partsIn` zone logic, returning `yyyy-mm-dd`. Never `toISOString().slice(0, 10)`.
- **`buildCSVString(rows, { bom = true })`.** Keeps the single writer and the formula escape (CLAUDE.md: every CSV goes through it); only the BOM becomes optional, because a web importer may read `﻿tmdbID` as an unknown column. Alternative: a second writer without either — rejected, it would drop the escape and fork the quoting rules.
- **Escape kept for `Title` and `Review`.** A review starting with `-` or `+` arrives in Letterboxd with a leading `'` (it shows the text as written). Matching is unaffected because it is by `tmdbID`; the manual import check (task 3.2) confirms it.
- **UI:** the Export button becomes an antd `Dropdown` with a plain `Button` trigger ("Export"), items "CSV (this app)" and "Letterboxd (movies)"; same footprint as today's button, so the header's wrap budget is unchanged. The Letterboxd item is disabled when the file would be empty.
- **Pure builder** `letterboxdRows(watched, ratings)` in `src/utils/letterboxdExport.ts`, so the rules are unit-tested without the page.

## Risks / Trade-offs

- [Letterboxd's importer rejects or misreads something we can't test in CI] → a manual import of a generated file into a real Letterboxd account before archiving (task 3.2); the user runs it.
- [Rounding loses the half step] → Letterboxd has no finer scale; stated in the spec.
- [Very large libraries exceed what Letterboxd accepts in one upload] → unknown limit; if the manual check hits one, split the file in this change.
