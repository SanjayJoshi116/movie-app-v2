## 1. Detail data

- [x] 1.1 `tmdb.ts`: add `keywords` to both `append_to_response` lists; `fetchCompany(id)`, `fetchKeyword(id)` through `sharedGet`; types
- [x] 1.2 (`DETAIL_KEYWORD_LIMIT`; test written, not run yet) `tmdb_proxy_views._DETAIL_TRIMS` keywords cap (20, both shapes); proxy trim test
- [x] 1.3 `LinkTags` component; Studios (≤6) and Keywords (≤20) rows on `MovieDetails` and `TVShowDetails`, through `appended.ts` guards

## 2. Pages

- [x] 2.1 `DiscoverByPage` for `/company/:id` and `/keyword/:id` (`useValidId`, name/logo header, `detailPageTitle`, not-found vs error)
- [x] 2.2 Movies/TV and sort in the query (`pickKey`), params through `filtersToTMDBParams`, `usePaginatedFetch` + `useInfiniteScroll` with `LoadMoreError`, `MediaCard` grid
- [x] 2.3 Back restore (`stashReturnState`, `loadedPages`, `scrollY`) like People
- [x] 2.4 Save loaded results as a list (`SaveAsListDialog`, mounted while open)

## 3. Tests and docs

- [x] 3.1 (written: `DiscoverByPage.test.tsx`, `detailLinks.test.ts`; passed 2026-12-11) Jest: rows render and hide, page kinds, type/sort switching drops stale results, restore, save as list
- [x] 3.2 (constants updated, company/keyword/discover/keywords-part checks added; passed 2026-12-11) `test_tmdb_live.py`: update `MOVIE_APPEND`/`TV_APPEND`, add company, keyword, discover and keywords-part checks; run `RUN_LIVE_TMDB=1 pytest -m live_tmdb`
- [x] 3.3 (written; passed 2026-12-11) E2E (TS) `e2e/discover-pages.spec.ts`: from a movie to a company page, switch type, scroll, open a title, Back restores; mocks for both endpoints
- [x] 3.4 (typecheck, lint, ruff pass; passed 2026-12-11) `npm run typecheck`, `npm run lint`, changed Jest files, backend proxy tests, `ruff check backend/`
- [x] 3.5 README, CLAUDE.md (detail sections: the keywords part and its trim; discover pages reuse browse sort floors and Back restore)
