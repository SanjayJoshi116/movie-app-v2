## Context

`ErrorBoundary` (`src/components/ErrorBoundary.tsx`) is a class component; its `DefaultErrorFallback` shows "Something went wrong" with a Refresh button and, in development only, the message. `App.tsx` wraps every route element in its own boundary (inside `BrowserRouter` and `ConfigProvider`), and `index.tsx` has one more at the root, outside the router. Routes are JSX `<Route path>` elements under a plain `BrowserRouter`, so React Router's data-router hooks (`useMatches`) aren't available. Mailed links (`/reset-password/*`, `/verify-email/*`, `/undo-change/*`) and `/tmdb-callback?request_token=…` carry secrets in the address. `.env.*` files are untracked by policy, and `package.json` sits outside `src/`, which CRA won't import from.

## Goals / Non-Goals

**Goals:**
- A way out of a crashed page that doesn't depend on the browser's Back.
- A report a user can paste into a message, with nothing personal in it.

**Non-Goals:**
- Sending reports anywhere (no endpoint, no third-party error tracker).
- Changing how the root boundary looks; it stays the last resort.

## Decisions

- **Fallback as a function component.** `DefaultErrorFallback` reads `useInRouterContext()`: inside a router it renders Go back, Copy details and Refresh; outside (the root boundary) it keeps Refresh only, since `useNavigate` would throw there. The class keeps catching; only its fallback changes.
- **Go back** calls `goBack(navigate, { fallback: "/home" })` (`src/utils/goBack.ts`), whose `from` is read from `location.state` like the detail pages, and which never leaves the app.
- **Route pattern from `useParams()`.** The fallback renders inside the matched `<Route>`, so `useParams()` returns that route's values. `crashReport()` (`src/utils/crashReport.ts`) rebuilds the pattern by replacing, segment by segment, each value with `:name` (a splat value with `*`), and drops the query string and hash entirely. So `/movie/550` → `/movie/:id`, `/reset-password/abc/def` → `/reset-password/:uid/:token`. If a segment can't be matched to a parameter on a mailed-link path (`isPublicLinkPath`), the report names only the route's first segment.
  - Alternative: pass each route's pattern to its boundary in `App.tsx` (30 edits that can drift from the `path` beside them). Rejected.
  - Alternative: `matchRoutes` over a copied route list. Rejected for the same drift.
- **Report text.** Four lines: `CINE DB <version>`, `Route: <pattern>`, `Error: <name>: <message>` (message cut at 300 characters, anything from a `?` to the next whitespace replaced by `?…`) and `Time: <ISO UTC>`. No user agent: it adds nothing a user can't say, and it fingerprints.
- **Copy.** `navigator.clipboard.writeText` when present and in a secure context; on a rejection or when absent, the fallback shows the report in a read-only `Input.TextArea` (labelled "Error details") with its text selected. Success shows a toast, "Details copied".
- **Version at build time.** `process.env.REACT_APP_VERSION`, read once in `src/constants/app.ts` (`APP_VERSION`, `"dev"` when unset). `Dockerfile.frontend` runs `REACT_APP_VERSION=$(node -p "require('./package.json').version") npm run build`, and CI's build step sets the same; `test_compose_config.py` checks the Dockerfile line. Not a tracked `.env.production`: every `.env.*` is local-only by policy.

## Risks / Trade-offs

- [A message can still hold data] → Query strings are cut and length capped; render errors rarely carry user data, and the user sees the text before pasting it anywhere.
- [Two route parameters with the same value] → Both segments get replaced; the pattern stays free of values, only possibly mislabels which is which.
- [Go back to the page that crashed it] → `from` is the page the user came from, not the crashed one; a crash on the fallback page itself shows its own error screen.
