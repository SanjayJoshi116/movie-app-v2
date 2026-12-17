## 1. Real file first

- [x] 1.1 Get a real ratings export and a real watchlist export (from the user), note their column names, title types and date formats in `design.md`, and change the plan where they differ. Don't commit the files

## 2. Reading

- [x] 2.1 `imdbCsv.ts` on the `csvParse.ts` helpers: columns by name, kind guess, types left out with counts, duplicate ids once
- [x] 2.2 `pickFindResult(data, titleType)` for the `/find` answer, beside `findDestination`

## 3. Running

- [x] 3.1 `importRunner.ts`: lookup through `pacedLookup`, write each batch of 200 with `bulkImport()`, totals, stop and continue, failed apart from unknown, `sessionGuard()`
- [x] 3.2 Watched rows from ratings: noon UTC with the zone UTC, skipped without a day

## 4. Dialog

- [x] 4.1 `ImdbImportModal`: file, kind, counts and estimate, watched question, progress with Stop and Continue, result with the list of titles not found (load the `frontend-design` skill first)
- [x] 4.2 Entries in Edit Profile (with `onBusyChange`) and `StartEmpty`; how to export from IMDb, in one sentence

## 5. Tests

- [x] 5.1 Parser unit tests and properties in `csvProperties.test.ts`
- [x] 5.2 Result picker: both lists filled, other list only, episode, empty, malformed
- [x] 5.3 Runner: batches, stop, continue, failed lookups, limits, ended session
- [x] 5.4 Dialog tests, `dialogsAxe.test.tsx`, an e2e import with a small invented file
- [x] 5.5 Live TMDB check: a movie's IMDb id gives that movie in `movie_results`, with poster and score

## 6. Docs and checks

- [x] 6.1 `CHANGELOG.md`, `README.md`, `docs/ARCHITECTURE.md`, `CLAUDE.md`, `CLAUDE_HISTORY.md`, `ideas.md`
- [x] 6.2 Changed tests, `npm run typecheck`, `npm run lint`, the live check
