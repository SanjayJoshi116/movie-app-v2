## Context

`App.tsx` loads 30 pages through `React.lazy`, each route wrapped in its own `ErrorBoundary`. The production build has hashed chunks (`INLINE_RUNTIME_CHUNK=false`, so the runtime chunk is a file too), and `nginx.conf` serves `/static/` with `try_files $uri =404` and `index.html` with `Cache-Control: no-cache` through its `$entry_cache_control` map. A tab from before a deploy therefore 404s on any chunk it hasn't loaded yet; webpack rejects the `import()` with a `ChunkLoadError` (or a "Loading CSS chunk" error), and the route boundary shows "Something went wrong · Refresh".

## Goals / Non-Goals

**Goals:**
- A stale tab recovers on its own once, and never loops.
- Most stale tabs are offered the new version before they hit a missing chunk.

**Non-Goals:**
- Reloading a tab without the user asking (except the one-time recovery above), or reloading in the middle of a form.
- A service worker or offline cache (idea 31, PWA).

## Decisions

- **One loader wrapper.** `lazyPage(() => import("./pages/X"))` (`src/utils/lazyPage.ts`) wraps `React.lazy`. On a rejection whose `name` is `ChunkLoadError` or whose message matches `/Loading (CSS )?chunk/`, it reads a sessionStorage marker (`cinedb_chunk_reload`, holding the time of the last automatic reload): absent or older than 60 s → write it, `window.location.reload()`, and return a promise that never settles (the page is going away); recent → rethrow, so the route boundary shows its error. Any other rejection rethrows at once. A successful load leaves the marker alone; the 60 s window, not a clear, is what stops a loop, so a later deploy can recover again. sessionStorage, because the marker belongs to the tab.
  - Alternative: retry the `import()` in place. Rejected: webpack caches the failed chunk request in the old runtime, and the old runtime can't know the new chunk names anyway.
- **Compare scripts, not a version file.** The check fetches `/` with `cache: "no-store"` and reads the `<script src="/static/js/…">` list from the answer (`DOMParser`), then compares it, as a set, with the `/static/js/` scripts in the running document (read once at start). Different sets → a new version. An answer without any `/static/js/` script (an error page, a proxy page) counts as a failed check.
  - Alternative: a `version.json` written by the build (idea 219's plan). It needs a build script, a Dockerfile step and a `$entry_cache_control` entry, and says nothing the hashed script names don't already say. `index.html` is already `no-cache`, so the comparison needs no server change.
  - Under `npm run dev` the page loads `/static/js/bundle.js` in both, so the notice never shows.
- **When to check.** On `visibilitychange` to visible and on window `focus`, only when the tab has been open 10 minutes and the last check was 10 or more minutes ago (`CHECK_INTERVAL_MS`). Uses `isPageVisible()` (`src/utils/pageVisibility.ts`), like the notifications poll. No timer runs in the background.
- **The notice.** `UpdateNotice`, mounted once in the shell: a small fixed bar above the bottom nav on phones and at the bottom of the content on wider screens, `role="status"`, "A new version of CINE DB is available", Reload (`window.location.reload()`) and Later. Later stores the script set it dismissed in memory; a different set shows it again. Not an antd `notification` toast, which disappears on its own.
- **No `ErrorBoundary` change.** The boundary still catches the second failure; its fallback is `crash-screen-actions`' concern.

## Risks / Trade-offs

- [A reload loses unsaved input] → It runs only when the user navigates to a page whose code is gone, which already unmounts the previous page.
- [A real outage of `/static/`] → One reload, then the error state; the marker window stops a second reload for 60 s.
- [Detecting a chunk error by message] → Both webpack 5 forms are matched (`ChunkLoadError` name, "Loading CSS chunk" message); anything else rethrows unchanged, which is today's behavior.
- [e2e timing] → The notice spec drives time with Playwright's `page.clock`, and routes `/` to an `index.html` with a different script name; no test waits 10 minutes.
