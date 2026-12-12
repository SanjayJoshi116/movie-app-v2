## Why

A tab opened before a deploy keeps running the old bundle. Its next visit to a page it hasn't loaded yet asks for a chunk the new image no longer has (`/static/` answers 404 on purpose), and the page's error boundary shows "Something went wrong". The user did nothing wrong, and a reload would have fixed it (idea 219, with 220).

## What Changes

- A page whose code fails to load because the tab's bundle is out of date reloads the tab once, to the same address, and opens there on the new version. If the code still fails right after that reload, the page shows its error state as today, so an outage can't loop.
- A tab that has been open a while checks, when it comes back to the foreground and at most every 10 minutes, whether a newer version of the app is being served. If so, a quiet "A new version of CINE DB is available · Reload" notice appears, so most tabs move on before they ever hit a missing chunk. Later hides it until the next new version.
- The check compares the scripts the tab runs with the ones the served `index.html` names. No build step, `version.json` or nginx change: `index.html` is already served `no-cache`.
- Nothing changes under `npm run dev`, where the bundle name never changes.

## Capabilities

### New Capabilities
- `app-updates`: how an open tab handles a newer deploy: a one-time reload when its page code is gone, and a notice when a new version is served.

### Modified Capabilities
- `load-states`: "A page that fails to render keeps the app usable": a page whose code is gone after a deploy reloads once before showing its error state.

## Impact

- Frontend: a lazy-page wrapper around `App.tsx`'s 30 `lazy()` imports, a version check (`src/utils/appVersion.ts`), an `UpdateNotice` in the shell.
- No backend, nginx, Dockerfile or API change. One extra `GET /` at most every 10 minutes while a tab is in use.
- Tests: Jest for the wrapper and the script comparison; one e2e spec (a chunk answering 404, a changed `index.html` under Playwright's clock).
