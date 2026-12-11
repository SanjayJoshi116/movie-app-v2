## Why

The app imports from Letterboxd-style CSVs but can't send a library back. A user who also keeps a Letterboxd diary, or wants to leave, has to re-log every film by hand (ideas.md F2, idea 64; the reverse of idea 14).

## What Changes

- The Watched page's "Export CSV" becomes an "Export" menu with two entries: "CSV (this app)" (today's file, unchanged) and "Letterboxd (movies)".
- The Letterboxd file has Letterboxd's import columns `tmdbID`, `Title`, `Year`, `WatchedDate`, `Rating10`, `Review`: one row per watched movie, joined with its rating and review, plus one row per rated movie that isn't watched (no `WatchedDate`). Series are left out (Letterboxd takes films only).
- `WatchedDate` is the watch's day in the zone it was logged in (`yyyy-mm-dd`), never a UTC slice. `Rating10` is the app's 0.5–10 score rounded to Letterboxd's whole 1–10 steps.
- Written through `buildCSVString` (formula escape kept) and `downloadBlob`; `buildCSVString` gains a `bom` option, off for this file only, since the byte order mark exists for Excel and a web importer can misread the first header.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `data-backup`: a Letterboxd-format export of watched and rated movies.

## Impact

- New `src/utils/letterboxdExport.ts` (+ tests); `src/utils/export.ts` (`bom` option); `src/utils/formatDate.ts` (an ISO-day twin of `formatDateInTz`); `src/pages/WatchedPage.tsx` (Export menu).
- No backend or dependency change; reads the already loaded watched list and ratings.
