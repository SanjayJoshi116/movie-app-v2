## Why

Movie details carry `belongs_to_collection`, but no page shows a franchise: the movie page only offers "Save collection as list". A user can't see which parts of a series they've seen, what's left, or put the rest on their watchlist in one go (ideas.md F3, idea 199; the franchise half of idea 8).

## What Changes

- New page `/collection/:id`: the collection's name, backdrop and overview, and its movies in release order as a poster grid with a seen mark on each watched part and "upcoming" on parts not yet released, plus "N of M seen" (counting released parts).
- "Add unseen to watchlist": every released part that isn't watched or already on the watchlist, written in one request through the watchlist bulk endpoint, with the usual added / skipped / over-limit report.
- "Save collection as list" moves from the movie page to the collection page (same tool, same list rules). The movie page shows a "Part of <collection>" link to the collection page instead.
- One TMDB request per page (`/collection/{id}` through `sharedGet`, already used by the list tool and proxy-cached).
- The route reads its id through `useValidId`, sets its title through `detailPageTitle`, and Back goes through `goBack`.

## Capabilities

### New Capabilities

- `collection-pages`: a page per TMDB collection with seen progress and a watchlist action.

### Modified Capabilities

- `user-lists`: "Save collection as list" is offered on the collection page instead of the movie page.

## Impact

- New `src/pages/CollectionPage.tsx` (+ tests), a route in `App.tsx`, `MovieDetails.tsx` (link replaces the button and its collection loading state), `listTools.ts` (parts parser keeps the release date).
- No backend change; the live TMDB check `test_movie_collection` already covers `/collection/{id}`'s shape and gains the fields the page reads (`overview`, `backdrop_path`, parts' `release_date`).
- nginx: no new origin (images come from the existing TMDB image host).
