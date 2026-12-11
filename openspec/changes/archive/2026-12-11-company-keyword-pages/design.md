## Context

Detail pages load everything in one appended request and map parts through `src/utils/appended.ts` guards; the proxy trims parts in `trim_detail` (`_DETAIL_TRIMS`) before caching, and `test_tmdb_live.py` keeps `MOVIE_APPEND`/`TV_APPEND` in step with `tmdb.ts` (drift check). TMDB shapes: movie `keywords.keywords[]`, TV `keywords.results[]`, both `{id, name}`; `production_companies[]` `{id, name, logo_path}` on both. `/company/{id}` → `{id, name, logo_path, ...}`, `/keyword/{id}` → `{id, name}`. Discover: `discoverMovies`/`discoverTV` via `sharedGet`; `filtersToTMDBParams` applies sort floors; `usePaginatedFetch` + `useInfiniteScroll` + `stashReturnState` give Home/Anime/People their Back restore; `MediaCard` takes `toMediaSummary(...)`. The browse filter drawer and its per-scope reset belong to `/movies`, `/tv`, `/anime` only (`browseScope`).

## Goals / Non-Goals

**Goals:** studio and keyword links on every detail page, and pages behind them with the browse pages' grid, sort and Back restore.

**Non-Goals:** the filter drawer on these pages (genre/year/rating filters; the sort is enough to explore one studio), TV networks (a different TMDB concept, `with_networks`), following (`follow-studios`), a keyword search page.

## Decisions

- **One page component, two routes**: `DiscoverByPage({ kind: "company" | "keyword" })`. The kind decides the name request (`fetchCompany`/`fetchKeyword`) and the discover param (`with_companies`/`with_keywords`). Ids through `useValidId`.
- **Media type and sort in the address** (`?type=movie|tv&sort=…`, read through `pickKey`), so a shared or reloaded URL shows the same grid; a change replaces the query and resets to page 1. Back restore uses `stashReturnState({ scrollY, loadedPages, isReturn: true })` like People, with type and sort already in the URL.
- **Sort options** are the browse pages' list for that media type (TV has no title/release-date sorts, as in `filtersToTMDBParams`), and params come only from `filtersToTMDBParams({ ...defaults, sort })` so the floors stay in one place.
- **Superseded results**: `usePaginatedFetch`'s `fetchPage` changes identity with id, type and sort, which already drops stale pages.
- **Keywords part**: add `keywords` to both append lists; `_DETAIL_TRIMS["keywords"] = {"keywords": 20, "results": 20}` (the trim only touches keys that are lists, so one entry covers both shapes). Read with `arrayOr` from `keywords.keywords` (movie) or `keywords.results` (TV).
- **Facts rows**: Studios and Keywords render as antd `Tag`s wrapped in router `Link`s (real hrefs), inside the existing facts area of both detail pages, through one shared `LinkTags` component so the two pages don't fork.
- **Save as list**: `saveTitlesAsList()` via `SaveAsListDialog` with the loaded items, named after the company/keyword; disabled while nothing is loaded.
- **Live checks**: shape checks for `/company/{id}` (A24, 41077), `/keyword/{id}` (time loop, 4379), discover movie/tv with each param returning results, and the `keywords` part on Fight Club and Breaking Bad; update the two append constants.

## Risks / Trade-offs

- [Rating/Title sorts with vote floors can leave a small studio with few results] → Popularity is the default; the floors are what keep the other sorts readable on the browse pages too.
- [The detail answer grows by up to 20 keywords] → a few hundred bytes after the trim, cached with the rest.
- [Appending a part changes the proxy cache key of every detail page] → existing entries age out within 6 h; a one-time cold start, no correctness issue.
