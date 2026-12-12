## Why

When a page fails to render, its error screen offers only Refresh. Refresh rarely helps with a render bug, the way out is the browser's Back, and a user who wants to report the problem has nothing to copy: the error text is shown only in development (idea 226).

## What Changes

- The per-page error screen offers **Go back** (to the previous in-app page, or a fixed page when there is none, as the detail pages' Back does) beside Refresh.
- **Copy details** copies a short report: the app version, the route pattern (`/movie/:id`, never the address's values, query string or hash), the error's name and message (query strings cut out), and the time. If the clipboard isn't available, the same text is shown selectable instead.
- The app version is baked in at build time from `package.json`; a build that doesn't set it reports `dev`.
- The navigation and theme stay usable around the error, as today. The last-resort root boundary (outside the router) keeps Refresh only.

## Capabilities

### New Capabilities
_None._

### Modified Capabilities
- `load-states`: added: a page's error screen offers a way back and a copyable report that carries no personal data from the address.

## Impact

- Frontend: `ErrorBoundary`'s default fallback becomes a function component using router hooks when inside a router; a small `crashReport()` helper.
- `Dockerfile.frontend` passes the version into `npm run build` (`REACT_APP_VERSION`); `test_compose_config.py` checks it. CI's build job sets it the same way.
- No backend or API change; nothing is sent anywhere, the report is only copied.
