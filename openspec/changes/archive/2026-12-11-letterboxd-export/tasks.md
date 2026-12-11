## 1. Utils

- [x] 1.1 (tests written, not run yet) `formatDate.ts`: `isoDateInTz(iso, tz)` (`yyyy-mm-dd`, device fallback), sharing `partsIn`; tests incl. the New York near-midnight case
- [x] 1.2 `export.ts`: `buildCSVString(rows, { bom })` defaulting to true; `downloadCSV` passes it through; existing BOM tests unchanged plus one for `bom: false`
- [x] 1.3 (tests written, not run yet) `src/utils/letterboxdExport.ts`: `letterboxdRows(watched, ratings)` (movies only, watched newest first then rated-only, `Rating10` rounding and clamp, year only 1800–3000) and `downloadLetterboxd()`; `letterboxdExport.test.ts` covers every spec scenario plus a review with a comma, a newline and a leading `-`

## 2. Page

- [x] 2.1 `WatchedPage.tsx`: "Export" dropdown with "CSV (this app)" (today's `handleExport`) and "Letterboxd (movies)" (disabled when no rows); reads ratings from the app context
- [x] 2.2 (written as `WatchedExport.test.tsx`; no earlier Watched export Jest test existed, the Python e2e button check was renamed; passed 2026-12-11) Jest: the menu offers both, the Letterboxd entry builds the expected rows; update the existing Watched export test for the menu
- [x] 2.3 (passed 2026-12-11 (responsive.spec phone 360 /watched)) Check the header still wraps without overflow at 360 px (e2e `responsive.spec.ts` covers the Watched page; run it if it does, else a screenshot)

## 3. Verify and docs

- [x] 3.1 (typecheck and lint pass; passed 2026-12-11) `npm run typecheck`, `npm run lint`, the changed Jest files
- [x] 3.2 (skipped 2026-12-11: the user has no Letterboxd account, so a real import was never tried; the file format rests on `letterboxdExport.test.ts` only) Manual (user): import a generated file into a Letterboxd account; confirm matches, dates, ratings, a review starting with `-`; record the result in the change before archiving
- [x] 3.3 README feature list; CLAUDE.md "Imports, backups" bullet: the `bom` option and that the Letterboxd file uses it
