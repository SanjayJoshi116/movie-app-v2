## Why

A watchlist answers "what did I want to see", not "what can I watch now": it has no length, no genre, and no word on whether a title is on a service the user has (ideas.md 11).

## What Changes

- The Watchlist page gets three filters: length, genre, and "On my services".
- It says how many titles it couldn't judge, instead of hiding them silently.
- "Surprise me" opens one of the titles shown.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `library-filters`: the Watchlist's filters by length, genre and service, and Surprise me.
- `watchlist-facts`: the facts of a whole watchlist can be read.

## Impact

- Needs `watchlist-releases` (the facts) and `my-services` (the services) first.
- Backend: one read endpoint, `watchlist/facts/`. No migration, no new kind of TMDB request.
- Frontend: `WatchlistPage.tsx` and `FilterBar`'s extra controls; `useLibraryFilters` takes them through its `extraFilter`.
