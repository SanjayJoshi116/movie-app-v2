## Why

Detail pages load `production_companies` but don't show them, and don't load keywords at all, so there's no way to go from a film to "more from A24" or "more time-loop films". It is also the page that following a studio (idea 49, `follow-studios`) and a studio as a list (idea 48) need (ideas.md F3, idea 202).

## What Changes

- Movie and TV detail pages show **Studios** (production companies, up to 6) and **Keywords** (up to 20) as links in the facts area.
- Keywords come in the same single detail request: `keywords` joins both `append_to_response` lists, and the proxy's `trim_detail` caps it at 20 before caching.
- Two new pages, `/company/:id` and `/keyword/:id`: the company's or keyword's name (and logo for a company), a Movies / TV switch, a sort select (Popularity, Rating, Newest, Oldest, Title with the existing vote floors), and an infinite-scroll poster grid of `MediaCard`s from TMDB discover (`with_companies` / `with_keywords`).
- Back from a title opened on these pages restores the media type, sort, loaded pages and scroll position, like the browse pages.
- "Save these results as a list" (idea 48's browse side): saves the loaded results through the existing list tool.
- Live TMDB checks for `/company/{id}`, `/keyword/{id}`, discover with each param, and the `keywords` part's shape.

## Capabilities

### New Capabilities

- `discover-pages`: company and keyword pages listing their titles.

### Modified Capabilities

- `title-details`: detail pages name their studios and keywords as links.

## Impact

- Frontend: `src/api/tmdb.ts` (append lists, `fetchCompany`, `fetchKeyword`), `MovieDetails.tsx`, `TVShowDetails.tsx`, new `src/pages/DiscoverByPage.tsx` (one component, two routes), routes in `App.tsx`, `useValidId` on both.
- Backend: `tmdb_proxy_views._DETAIL_TRIMS` (keywords cap); `test_tmdb_proxy` trim test; `test_tmdb_live.py` (append drift constants, new shape and query checks).
- No new external origin (company logos come from the TMDB image host already in the CSP).
