## 1. Data helpers

- [x] 1.1 (`isoDateInTz` came with letterboxd-export; tests written, not run yet) `isoDateInTz` in `formatDate.ts` if `letterboxd-export` hasn't added it yet; `src/utils/onThisDay.ts` (+ tests: zones, earlier years only, 29 February, ordering)
- [x] 1.2 (named `getRecentEpisodeProgress(pageSize)`) `getEpisodeProgressPage(pageSize)` in `userApi.ts`

## 2. Page and strips

- [x] 2.1 `HomeStrip` shell (h2, link, loading, `LoadError` with retry, horizontal CSS scroll row) and its CSS in `App.css` (both themes)
- [x] 2.2 Strips: Continue watching, To rate, New from people you follow, From your watchlist, For You, On this day; each hidden when empty, session-checked, superseded answers dropped
- [x] 2.3 `PersonalHomePage.tsx` at `/home` with `usePageTitle("Home")` and the all-empty start actions

## 3. Routing and nav

- [x] 3.1 `/` → `/home`; `DEFAULT_PATH` → `/home`
- [x] 3.2 (done in code: wordmark link and More entry; passed 2026-12-11: at 1366×768 the sidebar's scrollHeight equals its clientHeight (768) on /home, /watched, /watchlist, /movies, /tv and /anime, no overflow) Sidebar wordmark (full and compact) links to `/home`; BottomNav More drawer lists Home first; check sidebar `scrollHeight` vs `clientHeight` at 1366×768 is unchanged

## 4. Tests and docs

- [x] 4.1 (written: `PersonalHomePage.test.tsx`, `onThisDay.test.ts`, `postLoginPath` defaults; passed 2026-12-11) Jest: each strip's show/hide rules, a failing strip beside working ones, sign-out drops late answers, routing defaults
- [x] 4.2 (written: base mocks, `/movies`→`/home` assertions in auth/a11y-routing tests, `e2e/home.spec.ts`; passed 2026-12-11) E2E base mocks for episode progress and for-you (TS and Python); update tests expecting `/movies` after `/` or a direct sign-in; new `e2e/home.spec.ts` (strips, links, phone layout, responsive checks)
- [x] 4.3 (typecheck and lint pass; passed 2026-12-11) `npm run typecheck`, `npm run lint`, changed Jest files
- [x] 4.4 README, CLAUDE.md (Home strips read existing data; the wordmark link; nav budget note); `ideas.md` idea 4 built by this change
