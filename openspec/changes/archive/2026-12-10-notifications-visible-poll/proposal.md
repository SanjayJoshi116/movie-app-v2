## Why

`useNotifications` polls every 3 minutes on a bare `setInterval` in every open tab, visible or not. Each poll spends the per-user `notifications` rate (30/min) and can wait up to 15 s on TMDB for credits nobody is looking at. A user with five tabs open runs five pollers; only the one in front is read (ideas.md 130).

## What Changes

- The notifications poll runs only while the tab is visible. A hidden tab stops its timer; when the tab becomes visible again it polls once at once and restarts the 3-minute interval.
- A follow-change refresh (the 1.5 s debounced one) that falls due while the tab is hidden waits for the tab to become visible, then runs once (folded into the return poll).
- Mark-seen, the session-generation and request-id guards stay as they are.
- No sharing of a poll's answer between tabs: that belongs with live tab sync (idea 61). Pausing hidden tabs already leaves one active poller in practice.

## Capabilities

### New Capabilities
<!-- none -->

### Modified Capabilities
- `notifications`: the shared poll pauses in hidden tabs and polls once on return.

## Impact

- Frontend only: `src/hooks/useNotifications.ts` (visibility listener, timer start/stop), its Jest tests.
- No backend, API or e2e mock changes. e2e pages are visible, so existing specs see the same requests.
