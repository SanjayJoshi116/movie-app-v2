## 1. Parser and lookup

- [x] 1.1 `src/utils/titleLink.ts`: `parseTitleLink()` for the four hosts, bare IMDb ids and text around a link
- [x] 1.2 `src/api/tmdb.ts`: `findByImdbId(id)` through `sharedGet`, its type, and a reader that picks the destination path from the answer, tolerant of malformed lists

## 2. Search

- [x] 2.1 `SearchPage.tsx`: parse `q` first; redirect, rewrite the search, or mount the lookup; keep links out of the context
- [x] 2.2 `ImdbLookup`: loading, no match, error with Retry, superseded answers dropped
- [x] 2.3 `SearchBox.tsx`: a recognised link isn't added to recents and leaves the box
- [x] 2.4 `/` focuses the sidebar's search box when it is shown; row in `KeyboardHelp`'s "Anywhere" group

## 3. Tests

- [x] 3.1 `titleLink.test.ts`: every form in the spec, locale and mobile hosts, season, lookalike hosts, other schemes, ids out of range, slugs with and without a year, plain text
- [x] 3.2 Jest for the search page: each kind, not found, failure then Retry, a second link during a lookup, recents untouched; `/` from the page, in a field, in a dialog, with a modifier and with the box hidden
- [x] 3.3 `e2e/search-url.spec.ts`: paste a TMDB link and go Back; paste an IMDb link with `/find` mocked (CI runs it)
- [x] 3.4 `test_tmdb_live.py`: `/find` for a movie, a show, a person and an episode, with the fields the reader uses; run `RUN_LIVE_TMDB=1 pytest -m live_tmdb -k find`

## 4. Docs and checks

- [x] 4.1 `README.md` features, `CLAUDE.md` (links from other sites go through `parseTitleLink`), `CHANGELOG.md`, `ideas.md` 5
- [x] 4.2 Changed tests, `npm run typecheck`, `npm run lint`
