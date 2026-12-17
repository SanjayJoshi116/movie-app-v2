## Why

The Release Calendar and the bell know the people, studios and shows a user follows, but not the titles on their watchlist, which are the ones they said they want to see. Nothing tells them that a film they saved is now out to watch at home (ideas.md 10).

## What Changes

- The server keeps "watchlist facts" for watchlist titles: release dates, runtime, genres and streaming services, from one TMDB request per title, shared by all users.
- The bell tells when a watchlist movie comes out digitally, and when a watchlist show starts a season.
- The Release Calendar gets a "From your watchlist" switch.

## Capabilities

### New Capabilities

- `watchlist-facts`: what is known about watchlist titles and how it is fetched.

### Modified Capabilities

- `notifications`: items for watchlist titles.
- `release-calendar`: the watchlist switch.

## Impact

- Backend: a movie facts fetcher and cache alias, a new version of the show facts (`show:v3:`) with genres, episode length and services, `notifications_views.py`, a `watchlist/upcoming/` endpoint. No migration.
- Frontend: `CalendarPage.tsx`, the bell's items and links, the region sent with the poll and mark-seen.
- TMDB: `/movie/{id}` with `release_dates,watch/providers`; `/tv/{id}` gains `watch/providers`.
- `tonight-filters` reads the same facts with no further kind of request.
