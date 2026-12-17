## 1. Facts

- [x] 1.1 `title_facts` cache alias: dev and production settings, own LocMem location, clear in `backend/conftest.py`, production table like the other aliases
- [x] 1.2 `title_facts.py`: the movie `DeadlineFetcher`, trimming to first release, runtime, genres and per-region cinema day, digital day and services; `digital_release(facts, region)` with the earliest, two-year and US-fallback rules
- [x] 1.3 Show facts v3 in `show_news.py`: genres, latest episode length, services per region; bump the key; Up Next and show news unchanged
- [x] 1.4 `watchlist_candidates(user, limit)`: unwatched, unmuted for the bell, pinned first then newest

## 2. Bell

- [x] 2.1 Digital and season items for the watchlist in `_all_items`, last in the shared deadline; `region` read through a serializer
- [x] 2.2 The same items in mark-seen from saved facts, through the same selection
- [x] 2.3 Client: send the region with the poll and mark-seen, poll again when it changes; item text, US label, link

## 3. Calendar

- [x] 3.1 `GET /api/watchlist/upcoming/` with its serializer, budget, throttle scope and `unchecked`
- [x] 3.2 "From your watchlist" switch, merge and marks, "check more", empty note, inline error with Retry, `.ics` export (load the `frontend-design` skill first)

## 4. Tests

- [x] 4.1 Facts: several digital dates, re-release, US fallback, malformed parts, 404, failure not saved, expired copy
- [x] 4.2 Poll: added-after rule, watched and muted titles, tracked and watchlist once, fetch count, deadline pinned under `--timeout`, mark-seen without TMDB
- [x] 4.3 Endpoint: window and region validation, `unchecked`, budget pinned under `--timeout`
- [x] 4.4 Calendar page and bell item tests; e2e mocks, `test_e2e_mock_shapes.py`
- [x] 4.5 Live TMDB checks: the movie and show requests hold the parts the facts read

## 5. Docs and checks

- [x] 5.1 `CHANGELOG.md`, `README.md`, `docs/ARCHITECTURE.md` (facts, digital date rules), `CLAUDE.md`, `CLAUDE_HISTORY.md`, `ideas.md`
- [x] 5.2 Changed tests, `npm run typecheck`, `npm run lint`, `ruff check backend/`, the live check
