## 1. Server

- [x] 1.1 `bulk_watched` and `bulk_watchlist` return `id` when exactly one entry was sent and added

## 2. Hooks

- [x] 2.1 `restore(entry)` in `useWatched` and `useWatchlist`: one-entry bulk add in the title's in-flight slot, id recorded, quiet reload when skipped; an over-limit answer is an error
- [x] 2.2 `useUndoableRemoval` with the messages, the session check and the pin note

## 3. Buttons

- [x] 3.1 Use it for unwatch in `MediaCard`, `useTitleActions`, `RecommendationsPage` and `WatchlistPage`
- [x] 3.2 Use it for watchlist removal in `MediaCard`, `useTitleActions` and `RecommendationsPage`

## 4. Tests

- [x] 4.1 Backend: `id` for one added entry, none for several or a skipped one; every field round-trips
- [x] 4.2 Hooks: order behind a pending removal, remove after restore, skipped entry, ended session, limit reached
- [x] 4.3 Messages at each place; update the existing "Removed from…" expectations (`detailActions`, `gridCardKeys`, `useTitleActions`, `test_watchlist.py`)

## 5. Docs and checks

- [x] 5.1 `CHANGELOG.md`, `README.md`, `CLAUDE.md` (which removals offer Undo), `CLAUDE_HISTORY.md`, `ideas.md`
- [x] 5.2 Changed tests, `npm run typecheck`, `npm run lint`, `ruff check backend/`
