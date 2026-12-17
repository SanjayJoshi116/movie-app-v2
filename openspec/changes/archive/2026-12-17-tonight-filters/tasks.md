## 1. Server

- [x] 1.1 `GET /api/watchlist/facts/` over `watchlist_candidates()` and both fetchers: region serializer, budget, throttle scope, `unchecked`

## 2. Watchlist page

- [x] 2.1 `useWatchlistFacts(enabled, region)`: asks while a filter is on, one request at a time, until nothing new comes; drops superseded and ended-session answers
- [x] 2.2 Pure filter helper: length, genre names, services, and whether a title could be judged
- [x] 2.3 Controls in the filter bar, the "couldn't be checked" line, error with Retry, pagination readiness, session keys with validated restore, "Clear filters" (load the `frontend-design` skill first)
- [x] 2.4 "Surprise me" with `stashReturnState()`

## 3. Tests

- [x] 3.1 Endpoint: own titles only, limits, `unchecked`, region check, budget pinned under `--timeout`, TMDB failure
- [x] 3.2 Helper: each filter, unknown values, shows by episode, same genre name for movies and TV
- [x] 3.3 Page: no request unless used, partial results, failure, pins, restore, Surprise me across pages and disabled
- [x] 3.4 e2e mocks, `test_e2e_mock_shapes.py`, axe coverage with the filters on

## 4. Docs and checks

- [x] 4.1 `CHANGELOG.md`, `README.md`, `docs/ARCHITECTURE.md`, `CLAUDE.md`, `CLAUDE_HISTORY.md`, `ideas.md`
- [x] 4.2 Changed tests, `npm run typecheck`, `npm run lint`, `ruff check backend/`
