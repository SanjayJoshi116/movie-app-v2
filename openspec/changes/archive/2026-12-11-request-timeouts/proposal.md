## Why

None of the three API clients (`userApi`, `publicApi`, the TMDB client) sets a timeout; only logout (5 s) and token refresh (10 s) do. A request on a dead connection (a phone leaving Wi-Fi, a stalled proxy) keeps its spinner and its in-flight slot until the browser gives up, minutes later. Meanwhile a repeat click joins the stuck request, a different action on that title queues behind it, and a dialog that holds while saving can't be closed (ideas.md 174).

## What Changes

- Every request from the three clients gets a default time limit above every server-side budget and gunicorn's `--timeout`, so a request the server is still legitimately working on is never cut short.
- Requests that are long by nature (bulk import and bulk remove chunks, avatar upload, clearing the library, deleting the account) get a longer limit.
- The existing logout and refresh limits stay as they are.
- A request that runs out of time ends like any request with no answer: the user sees the existing "Can't reach the server" message, the in-flight slot is freed, and a held dialog can be closed or retried.

## Capabilities

### New Capabilities
<!-- none -->

### Modified Capabilities
- `load-states`: adds a requirement that a request with no answer ends within a fixed time, for loads and writes alike.

## Impact

- `src/api/userApi.ts` (both clients and the long-running calls), `src/api/tmdb.ts`, `src/components/ProfileModal.tsx` (account deletion); a shared constants module for the limits.
- Jest tests for the clients' defaults and the long calls' overrides; a test tying the default limit to the server budgets and gunicorn's `--timeout`.
- CLAUDE.md (API client conventions), `docs/ARCHITECTURE.md`. No backend, API or e2e mock change.
