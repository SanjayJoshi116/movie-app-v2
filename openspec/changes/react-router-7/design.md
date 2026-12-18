## Context

See proposal.md for why. The app uses React Router as a plain component router: one `BrowserRouter` in `src/index.tsx`, one `<Routes location={location} key={location.pathname}>` in `App.tsx` inside `<Suspense>` + `<AnimatePresence mode="wait">`, route pages loaded through `lazyPage` (`React.lazy`), and no data APIs (no `createBrowserRouter`, loaders, actions, fetchers or `useBlocker`). Several modules read `window.history.state` directly: `goBack.ts` (`idx`), `browseReturnState.ts` (`usr`, written with `replaceState`), `ErrorBoundary.tsx` (`idx`) and `userApi.ts`'s forced logout (writes `{ usr: { from } }` before going to `/login`).

Checked against the published 7.18.8 package (2026-12-18):
- It accepts React 18 (`react >=18`), Node `>=20`. The npm `latest` tag is 8.5.5, which needs React 19: the version must be named, not taken from `latest`.
- Its root entry exports everything the app imports from `react-router-dom` today, and its `main` is CommonJS, so CRA's Jest 27 resolves it without a `moduleNameMapper` (`react-router-dom` 7 would need the `react-router/dom` subpath, which Jest 27 can't resolve through `exports`).
- `createBrowserHistory` still writes `{ usr, key, idx }` into `history.state`.
- `BrowserRouter` and `MemoryRouter` wrap each location update in `React.startTransition` unless `useTransitions={false}`.
- `TextEncoder`/`TextDecoder` serve server rendering and streaming, but one is built at import time (`lib/server-runtime/crypto.ts`: `var encoder = new TextEncoder()`), so jsdom needs them (found by the first Jest run, 2026-12-18).

## Goals / Non-Goals

**Goals:**
- The fixed version in, the allowlist entry out, CI's vulnerability gate green without it.
- Behavior identical to today, checked by the existing Jest and e2e suites rather than by new specs.
- A guard so `react-router-dom` can't return.

**Non-Goals:**
- React 19 or React Router 8; data routers; route-module or framework mode.
- Turning on transitions for navigation (a separate decision: it changes what a page shows while its chunk loads).
- Any refactor of routing code beyond the import path and the one prop.

## Decisions

**1. Depend on `react-router` (`^7.18.8`, caret like the other app dependencies; decided 2026-12-18), not `react-router-dom` 7.**
v7 merged the packages; `react-router-dom` 7 is a re-export shim whose DOM parts sit behind the `react-router/dom` subpath, which CRA's Jest 27 resolver can't follow (no `exports` support). Importing the root package works in Jest, webpack 5 and TypeScript alike. The caret stays inside 7.x, so a future `npm install` can't pull in 8 (React 19). Alternative considered: `react-router-dom@7` plus a Jest `moduleNameMapper` for the subpath — more config for no gain, and the shim may be dropped later.

**2. `useTransitions={false}` on `BrowserRouter` and on every test `MemoryRouter` (kept off, decided 2026-12-18).**
With transitions on, a navigation to a route whose lazy chunk isn't loaded keeps the old page on screen instead of showing the `<Suspense>` fallback, and the pathname-keyed `<Routes>` mounts later than today. That can shift `usePageTitle`'s announcement, the route announcer, `AnimatePresence`'s exit timing and the e2e waits on `.ant-skeleton`. Opting out keeps v6's synchronous updates, so this change stays a pure upgrade. Alternative considered: accept transitions and fix what breaks — a behavior change mixed into a security upgrade, harder to review and to roll back. For tests, one `TestRouter` in `src/testUtils/` wraps `MemoryRouter` with the same prop (decided 2026-12-18 over adding the prop to 52 tests by codemod: one place to change if transitions are turned on later). A `no-restricted-imports` entry steers test files from `MemoryRouter` to it, so a new test can't render under different timing than the app.

**3. One mechanical import rewrite, then a lint guard.**
All 106 files change only their import source (`"react-router-dom"` → `"react-router"`); names stay the same, except that tests swap `MemoryRouter` for `TestRouter`. A `no-restricted-imports` rule in `.eslintrc.js` bans `react-router-dom` everywhere (message pointing to `react-router`) and, in test files other than `TestRouter` itself, `MemoryRouter` from `react-router` (message pointing to `TestRouter`). It's a new rule key, so it doesn't interact with the shared `no-restricted-syntax` lists; like those, an override's list replaces the base one, so the shared entries go in a constant.

**4. A `TextEncoder` polyfill for Jest, added once a test proved it needed.**
The first Jest run failed 54 suites with `TextEncoder is not defined` at import (the server crypto helper's module-level encoder). `src/setupTests.ts` now assigns Node's `util` `TextEncoder` to the jsdom global (`TextDecoder` is only built inside functions). Browsers have both, so the app needs nothing.

**5. `history.state` readers stay as they are.**
v7 keeps the same `usr`/`idx` shape, so `goBack`, `browseReturnState`, `ErrorBoundary` and the forced logout need no edit; their existing tests (and the Back/restore e2e specs) are the check.

## Risks / Trade-offs

- [A v7 behavior difference not covered by a test, such as relative-path resolution in a splat route or `Navigate` timing] → The app has one splat route (`path="*"`, the not-found page, no relative links) and no relative `to` values; the whole Jest suite and all e2e shards run before archive, plus a live click-through of Back, restore, forced logout and a lazy page on a cold load.
- [Jest timing changes even with `useTransitions={false}` (v7 internals differ)] → Run every Jest suite, not only changed ones; fix waits, never add retries.
- [Bundle grows (v7 carries server-rendering code)] → Tree-shaking drops the unused exports; CI's bundle check against `bundle-budget.json` decides. If it fails, raise the budget only with a measured note.
- [A copied snippet re-adds `react-router-dom`] → The lint rule fails it.
- [The upgrade lands near 2027-03-10 and CI breaks first] → Build well before the date; the allowlist entry comes out in the same commit as the upgrade, never earlier.

## Migration Plan

Built now, after review (decided 2026-12-18), well before the allowlist's 2027-03-10 date. One commit: dependency swap, import rewrite, the `useTransitions` prop, lint rule, allowlist entry removed, docs. Frontend-only, no backend or data change. Rollback is a revert of that commit (and the allowlist entry comes back with it, still valid until 2027-03-10).
