## Context

`MovieDetails.tsx` reads `belongs_to_collection` from the appended detail answer (kept by `trim_detail`) and, on click, loads `fetchCollection(id)` (`/collection/{id}` through `sharedGet`, proxy-cached 6 h), parses parts with `collectionTitles()` (release order, undated last, ids and scores checked) and opens `SaveAsListDialog`. Watched/watchlist state comes from `WatchedContext` / the app context; `bulkImport("watchlist", entries, { guard })` writes up to 500 per request and answers `{added, skipped, ignored, overLimit}`, reported through `notAddedParts()`. Detail pages use `useValidId`, `detailPageTitle`, `goBack`, `LoadError notFound`, `MediaCardGrid`/`MediaCard`-style cards.

## Goals / Non-Goals

**Goals:** a franchise view with progress and a one-click "queue the rest", with no new backend.

**Non-Goals:** collection progress on person pages (idea 8's other half), following a collection, collection search, TV "collections" (TMDB has none).

## Decisions

- **Parser:** `collectionParts(parts)` in `listTools.ts` returns `{ title: ListToolTitle, releaseDate: string }[]` in the same order; `collectionTitles` becomes `collectionParts(...).map(p => p.title)`, so the list tool and the page can't disagree on order or on which parts are valid.
- **Upcoming = release date after `localISODate(new Date())` or blank**; these are excluded from "M" and from the watchlist action (adding an unannounced part is noise; it can still be added from its card).
- **Grid:** `MediaCardGrid` (uncapped, `limit={parts.length}`) with a per-item `subtitle` of the year and a seen/upcoming tag; it already renders `CardLink` poster cards. If `MediaCardGrid` can't take a badge, the subtitle carries "Seen" / "Upcoming" text (no new card component).
- **Watchlist action:** builds bulk entries from the parts (title through `mediaLabel`, poster, score), `bulkImport("watchlist", entries, { guard: sessionGuard() })`, then `reloadWatchlist()`, reported as "Added N" plus `notAddedParts()`. Guarded by a local running flag; a `SessionEndedError` ends silently.
- **Save as list** mounts `SaveAsListDialog` only while open, as the movie page did; the movie page loses `openCollection`, its loading state and the dialog, and renders a `Link` "Part of <name>" (name from `belongs_to_collection.name`, else "its collection").
- **404 vs failure:** TMDB's 404 through the proxy → `LoadError notFound`; anything else → `LoadError` with Retry (a retry token re-runs the fetch, superseded answers dropped).
- **Title:** `usePageTitle(detailPageTitle(state, { notFound: "Collection Not Found", error: "Couldn't load collection" }))`, generic "Collection" while loading.
- **Live check:** extend `test_movie_collection` to assert `overview` (str), `backdrop_path` (str or null) and each part's `release_date` (str) types.

## Risks / Trade-offs

- [Moving the save action costs one extra click from the movie page] → the collection page is where the decision is made anyway (you see the parts first).
- [Large collections (40+ parts, e.g. anthology series)] → one request, one grid; the bulk write handles up to 500 per chunk.
