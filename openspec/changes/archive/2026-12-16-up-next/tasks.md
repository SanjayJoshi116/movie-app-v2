## 1. Backend

- [x] 1.1 `show_news.py`: cleaned `seasons` in the facts, key `show:v2:`; `tracked_shows` moved here from `notifications_views` (both callers updated)
- [x] 1.2 `up_next_views.py`: status, count and next episode from facts, progress and the device's day; view with `limit`, deadline, shelf and watched left out, `pending`
- [x] 1.3 `up_next` throttle scope and rate, URL

## 2. Frontend

- [x] 2.1 `userApi.ts`: types and `fetchUpNext(limit?)`; wording helper (`upNextNote`) with `formatDateDMY`
- [x] 2.2 `ContinueWatchingStrip.tsx` on the new request, with the status in its note and "See all" to `/up-next`
- [x] 2.3 `UpNextPage.tsx` and its route (`lazyPage`, `ErrorBoundary`, `usePageTitle`): groups, Check again, loading, error, empty; load `frontend-design` first

## 3. Tests

- [x] 3.1 Backend status table: same season, across seasons, missing count, tracked past the count, caught up, ended, next today and already past, special as last episode, no facts, both stalled conditions, device day on either side of midnight
- [x] 3.2 Backend view: watched and shelved left out, order, `limit` bounds, 60 uncached shows within the deadline and fetch cap, deadline pinned under `--timeout`, another user's progress not shown, old cache key ignored, the bell's tests still pass
- [x] 3.3 Jest: groups and wording, absent groups, Check again keeps the list, failure and Retry, empty state, strip note with and without a status
- [x] 3.4 e2e: `/api/up-next/` in `mockAppApi` and `mock_base_django_routes`, `test_e2e_mock_shapes`; `home.spec.ts` updated; `/up-next` in `axe.spec.ts` with a show in each group (CI runs them)
- [x] 3.5 `test_tmdb_live.test_show_news_facts` also checks the cleaned `seasons`; run `RUN_LIVE_TMDB=1 pytest -m live_tmdb -k show_news`

- [x] 3.6 Review fixes (2026-12-16), each with tests: run-on episode numbers, a season not out yet on the device's day, `unknown` apart from `unchecked`, expired facts as a fallback, reload on a progress change

## 4. Docs and checks

- [x] 4.1 `README.md` features, `CLAUDE.md` (Notifications poll, Home), `CLAUDE_HISTORY.md`, `docs/ARCHITECTURE.md`, `CHANGELOG.md`, `ideas.md` 13
- [x] 4.2 Changed tests, `ruff check backend/`, `npm run typecheck`, `npm run lint`
