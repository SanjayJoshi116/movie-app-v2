## Why

CI's vulnerability scan flags GHSA-x8j4-g9rr-8j87 in `react-router` 6.30 (a ReDoS in `matchPath`/`matchRoutes` trailing-slash handling, high), fixed only in 7.18.3 and later. It passes today only through an entry in `security/allowlist.json` whose `review_by` is 2027-03-10; after that date CI fails in enforce mode (backlog 81). The risk here is low, since matching runs only in the browser of whoever opens a crafted address, but the gate makes the upgrade required, and doing it well before the date leaves room for CI to settle.

## What Changes

- Replace `react-router-dom` `^6.30.6` with `react-router` `^7.18.8` (the `version-7` tag; the `latest` tag is 8.x, which needs React 19). Every import in `src/` (106 files; the e2e specs import none) moves from `"react-router-dom"` to `"react-router"`; the names imported (`BrowserRouter`, `MemoryRouter`, `Routes`, `Route`, `Link`, `Navigate`, `useNavigate`, `useLocation`, `useParams`, `useSearchParams`, `useInRouterContext`, `matchPath`, `NavigateFunction`) all exist in v7's root package.
- Keep v6's navigation timing: `BrowserRouter` (and the tests' `MemoryRouter`) get `useTransitions={false}`, because v7 otherwise wraps every location change in `React.startTransition`, which changes what a lazy route page shows while it loads.
- Remove the GHSA-x8j4-g9rr-8j87 entry from `security/allowlist.json`.
- Tests render through one `TestRouter` (`MemoryRouter` with the same setting) instead of 52 bare `MemoryRouter`s.
- A lint rule bars `react-router-dom` imports, and bare `MemoryRouter` in tests, so neither can come back through a copied snippet.
- No visible change: same routes, same addresses, same Back behavior, same page titles and announcements. No backend change, no migration.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. This is a dependency upgrade meant to keep behavior identical; the `routing`, `view-state-restore`, `accessibility` and `load-states` specs stay as they are, and the existing Jest and e2e suites are the check that they still hold. The change sets `skip_specs: true`.

## Impact

- **Dependencies**: `package.json` / `package-lock.json` (`react-router-dom` out, `react-router` 7.18.8 in; it brings `cookie` and `set-cookie-parser`, unused by the SPA but bundled only if imported). Node 22 meets its `>=20` engine.
- **Code**: every file importing the router (`src/index.tsx`, `App.tsx`, pages, components, hooks, `utils/postLoginPath.ts`, `ErrorBoundary.tsx`); `history.state` readers (`goBack.ts`, `browseReturnState.ts`, `ErrorBoundary.tsx`, `userApi.ts`'s forced logout) keep working, since v7's browser history still stores `usr` and `idx`.
- **Tests**: Jest page and component tests (52 use `MemoryRouter`); the e2e specs need no edit. Jest 27 resolves `react-router` through its CommonJS `main`; v7 builds a `TextEncoder` at import time, which Jest 27's jsdom lacks, so `src/setupTests.ts` gets Node's `util` polyfill.
- **Security and CI**: the allowlist entry goes; the vulnerability gate must pass without it. Bundle size is checked against `bundle-budget.json`.
- **Docs**: `CLAUDE.md` Stack line (React Router v7), `README.md`, `CHANGELOG.md`, backlog 81.
- **Out of scope**: React 19, React Router 8, data routers (`createBrowserRouter`, loaders, actions), framework mode, and turning transitions on (a later, separate change if wanted).
