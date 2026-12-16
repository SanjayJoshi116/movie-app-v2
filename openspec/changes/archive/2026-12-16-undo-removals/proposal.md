## Why

One click on a poster card, a detail page, a For You card or the Watchlist page unmarks a watched title with no question and no way back, and its date, time zone, runtime and platform are lost. The watchlist button on cards, detail pages and For You does the same to a title's added date and pin (ideas.md 17).

## What Changes

- After an instant removal from the watched history or the watchlist, the message offers Undo for 6 seconds. Undo puts the entry back as it was, with its original date and details.
- Removals that ask first (Watchlist, Watched, Ratings, Didn't finish and list pages) keep their question and get no Undo.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `write-feedback`: instant removals can be undone.

## Impact

- `useWatched.ts` and `useWatchlist.ts` gain a `restore`, used by one shared hook in `MediaCard.tsx`, `useTitleActions.ts`, `RecommendationsPage.tsx` and `WatchlistPage.tsx`.
- `bulk_watched` and `bulk_watchlist` also return the id of the row when a single entry was sent and added. Additive; no migration, no TMDB request.
