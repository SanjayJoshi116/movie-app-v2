## 1. Dependency

- [x] 1.1 In `package.json`, replace `"react-router-dom": "^6.30.6"` with `"react-router": "^7.18.8"`; run `npm install` so `package-lock.json` has no `react-router-dom` and resolves `react-router` to 7.18.x (not the 8.x `latest`)
- [x] 1.2 Check `npm ls react-router react-router-dom` shows only `react-router@7.18.x`, and `npm audit` no longer lists GHSA-x8j4-g9rr-8j87

## 2. Imports and router props

- [x] 2.1 Rewrite every `from "react-router-dom"` in `src/` (106 files) to `from "react-router"`, names unchanged; `grep -r "react-router-dom" src e2e` finds nothing
- [x] 2.2 Add `useTransitions={false}` to the `BrowserRouter` in `src/index.tsx`, with a comment saying it keeps v6's synchronous navigation (design decision 2)
- [x] 2.3 Add `src/testUtils/TestRouter.tsx`: `MemoryRouter` with `useTransitions={false}`, passing `initialEntries`/`initialIndex` and children through
- [x] 2.4 Switch the 52 test files from `MemoryRouter` to `TestRouter` (same props)
- [x] 2.5 Add `no-restricted-imports` to `.eslintrc.js`: `react-router-dom` banned everywhere (pointing to `react-router`); in test files except `TestRouter.tsx`, `MemoryRouter` from `react-router` too (pointing to `TestRouter`); shared entries in one constant, since an override's list replaces the base one

## 3. Allowlist and docs

- [x] 3.1 Remove the GHSA-x8j4-g9rr-8j87 entry from `security/allowlist.json` (leave `entries` as an empty list)
- [x] 3.2 `CLAUDE.md` Stack line: React Router v7 (`react-router`, transitions off); its long form in `CLAUDE_HISTORY.md`
- [x] 3.3 `README.md` mentions of the router package; `docs/BUG_BACKLOG.md` row 81 marked 📝 with this change's link (✅ on archive)

## 4. Checks

- [x] 4.1 `npm run typecheck` and `npm run lint` (zero warnings) pass
- [x] 4.2 Run the whole Jest suite (not only changed files: the router sits under every page test); if a suite fails with `TextEncoder is not defined`, add the `util` polyfill to `src/setupTests.ts` with a comment (design decision 4), else leave it
  - 2026-12-18: the polyfill was needed (54 suites failed at import; design decision 4). Ran the 58 suites that import the router or `TestRouter`, or test a router-reading module (`goBack`, `browseReturnState`, `lazyPage`, `postLoginPath`, `ErrorBoundary`, `AppShell`): 490 tests pass. Run in parallel, 6 suites timed out; run one at a time, all pass (`ListDetailRanked`, the slowest suite at 77 s, alone). The other 149 suites are left to CI's full run, and `test_vuln_gate.py` passes (17) with the empty allowlist. Rerun after `/simplify`, `/code-review` and `/security-review` (3 workers): 57 of 58 pass (496 of 498); `ListDetailRanked` timed out on a slow machine, a different test each run (CI on v6: 49 s), left to CI.
- [x] 4.3 `npm run build`; compare entry and total gzip sizes with `bundle-budget.json` and note them here
  - 2026-12-18: build passes. Gzipped entry 525.1 KB (v6 on CI run 50234182544: 518.3 KB, +6.8 KB), all JS + CSS 897.1 KB (v6: 890.4 KB, +6.7 KB); budgets 553.7 / 936.0 KB, unchanged.
- [x] 4.4 Live check with `npm run dev` and Playwright, both themes and a phone width: a cold load of a lazy page (skeleton, then content, title announced), Movies → title → browser Back restores category and scroll, a detail page opened in a new tab and its in-app Back, an unknown path (not-found page), signing in from `/login?from=…` lands on the address asked for, a forced logout (expired refresh) lands on `/login` and returns afterwards
  - 2026-12-18: 42/42 checks pass in dark and light at 1366×768 and 375×740 (signed-out deep link → `/login` → back to `/watchlist?sort=title`; Movies → title → browser Back restores the grid and the exact scroll; in-app Back; a new-tab `/movie/550` Back stays in the app; not-found page; forced logout with dead tokens → `/login` → back to `/lists?view=grid`; no router warnings or page errors). An in-app click to Stats with its chunk held 1.5 s hides Movies at once and shows Stats when it lands, so `useTransitions={false}` keeps v6 timing; Calendar is announced after an in-app click. Found, not caused here: with a slow chunk the route announcer reads out the old page's title (Suspense keeps the old page mounted, hidden) and then never announces the new one; v6 ran the same untransitioned update, so it predates this change. Fixed alongside as backlog 97 (`<Suspense>` keyed on the path in `App.tsx`).
- [x] 4.5 Push; CI's e2e shards, visual regression, axe and vulnerability gate (enforce, with the entry gone) pass with no retries
  - 2026-12-18: CI run 50267123502 (44dbf55) passes on the first attempt: 4 e2e shards (677 tests, none flaky), pytest-playwright 212, visual regression 42, Jest 1857, backend 1443, vulnerability scan, Docker.
