## Context

`useNotificationsState` (one instance, `NotificationsProvider`) starts `refresh()` plus `setInterval(refresh, POLL_INTERVAL_MS)` on sign-in, and a second effect debounces a refresh on `FollowedPeopleContext.changes`. Neither looks at `document.visibilityState`.

## Goals / Non-Goals

**Goals:** no requests from hidden tabs; a returning tab is current within one request; no double poll on return.

**Non-Goals:** cross-tab sharing or leader election (dropped in review: pausing gives the same result); pausing other pollers (there are none on an interval).

## Decisions

- **Track "due" instead of polling on every show.** Keep `lastPollAt` (time the last refresh started) and a `pendingFollowRefresh` flag in refs. On `visibilitychange` → visible: if `now - lastPollAt >= POLL_INTERVAL_MS` or a follow refresh is pending, refresh once and restart the interval; otherwise restart a timeout for the remaining time. Polling on every show would turn rapid tab switching into a request storm against a 30/min rate.
  - Alternative: always poll on show, debounced. Simpler, but wastes the rate on alt-tab.
- **Timer, not interval, after a resume.** Use a self-rescheduling `setTimeout` so the next poll is measured from the last real poll; hidden → clear it.
- **Follow-change debounce while hidden:** the debounce timer still runs; when it fires and the page is hidden it sets `pendingFollowRefresh` instead of calling `refresh`. The visible handler then does one refresh.
- **Read visibility through one small helper** (`isPageVisible()`, `document.visibilityState !== "hidden"`), so jsdom tests can stub it; jsdom reports `visible` by default, which keeps existing tests unchanged.

## Risks / Trade-offs

- [A browser that never fires `visibilitychange` (old embedded webviews)] → visibility defaults to visible, so behavior falls back to today's.
- [A tab hidden for hours shows a stale bell until shown] → it polls the moment it's shown; the badge isn't visible while hidden anyway (no title-bar badge exists).
