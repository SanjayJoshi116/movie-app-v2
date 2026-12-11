## 1. Parser

- [x] 1.1 (plus `isUpcomingPart`; tests written, not run yet) `collectionParts()` in `listTools.ts` (title + release date, same order and checks); `collectionTitles` built on it; tests

## 2. Page

- [x] 2.1 `CollectionPage.tsx` at `/collection/:id` (`useValidId`, `detailPageTitle`, `goBack`, ErrorBoundary route): header (name, backdrop through `BACKDROP_URL`, overview), "N of M seen", grid with seen/upcoming marks
- [x] 2.2 Load states: loading, not found (invalid id or TMDB 404), error with Retry, superseded answers dropped
- [x] 2.3 "Add unseen to watchlist" (one guarded `bulkImport`, reload, report, disabled when nothing to add or running)
- [x] 2.4 "Save collection as list" moved here (`SaveAsListDialog` mounted while open)
- [x] 2.5 `MovieDetails.tsx`: "Part of <name>" link replaces the button, its loading state and dialog

## 3. Tests and docs

- [x] 3.1 (written: `CollectionPage.test.tsx`, `listTools.test.ts`; passed 2026-12-11) Jest: order and upcoming rules, seen count, watchlist action entries and report, not-found vs error, movie page link
- [x] 3.2 (check extended: overview, backdrop_path; passed 2026-12-11) Extend `test_tmdb_live.py::test_movie_collection` with the page's fields; run `RUN_LIVE_TMDB=1 pytest -m live_tmdb -k collection`
- [x] 3.3 (written: `e2e/collection.spec.ts`; `list-tools.spec.ts` moved to the collection page; passed 2026-12-11) E2E (TS) `e2e/collection.spec.ts`: open from a movie, seen marks, add unseen, save as list; update any test that used the movie page's save button
- [x] 3.4 (typecheck and lint pass; passed 2026-12-11) `npm run typecheck`, `npm run lint`, changed Jest files
- [x] 3.5 README, CLAUDE.md (list tools: Save collection as list lives on the collection page; new route reads its id through `useValidId`)
