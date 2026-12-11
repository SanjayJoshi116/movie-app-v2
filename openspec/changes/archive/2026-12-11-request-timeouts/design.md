## Context

See proposal.md for why. `userApi` and `publicApi` are `axios.create({ baseURL })` with no `timeout`; the TMDB client (`src/api/tmdb.ts`) the same. Only `logoutSession` (5 s) and `refreshTokens` (10 s, so a hung refresh can't hold the cross-tab lock) pass one per request. On the server every TMDB-waiting endpoint has a budget pinned under gunicorn's `--timeout` (30 s in `docker-entrypoint.sh`): the proxy's `PROXY_DEADLINE_SECONDS` (20), notifications and followed-people recommendations (15 each), the TMDB library and push budgets (calls × `TMDB_CALL_DEADLINE`). A request with no response already maps to `CONNECTION_ERROR` in `getApiError`, the in-flight slots free on settle (`createInflight`'s `finally`), and dialogs that hold (`RatingModal`, `MarkWatchedModal`, the import dialogs, Edit Profile) release when their promise rejects.

## Goals / Non-Goals

**Goals:**
- No request can stay pending for minutes; every limit is above what the server may take.
- One place defines the limits; a test ties them to the server's numbers.

**Non-Goals:**
- No automatic retry of a timed-out request (a timed-out write may have landed; the user decides, as after any dropped connection).
- No cancel-on-leave (`AbortController` per page): the server thread runs to its own deadline anyway (ideas.md 180, dropped).
- No change to logout's or refresh's own limits.

## Decisions

- **Two limits in `src/constants/network.ts`: `REQUEST_TIMEOUT_MS` = 45 000 and `LONG_REQUEST_TIMEOUT_MS` = 180 000.** 45 s is above gunicorn's 30 s `--timeout` plus a margin for a slow network, so a request the server is still working on is answered first. 180 s covers a 2 MB bulk chunk or a 5 MB photo on a slow uplink and a 20,000-row delete. Alternative: one limit for everything; rejected, a 500-row chunk on a small host is legitimate work that a 45 s limit would count as failed (and the import would report its rows as failed).
- **Defaults on the instances, overrides per call.** `timeout: REQUEST_TIMEOUT_MS` in each `axios.create`, so every existing and future call is covered without touching call sites. The long calls pass `{ timeout: LONG_REQUEST_TIMEOUT_MS }`: `postBulkChunks`, `bulkRemove`, `uploadAvatar`, `clearLibrary`, and account deletion (moved from an inline `userApi.delete` in `ProfileModal` to a `deleteAccount(password)` helper in `userApi.ts`, so the override lives with the others). The interceptor's replays (`userApi(original)`) reuse the original config, timeout included.
- **TMDB client gets the same default.** The proxy answers within `PROXY_DEADLINE_SECONDS` (20) or with a saved copy; 45 s is well above it. `sharedGet` shares one request, so a timeout ends it for every waiter at once, which is what each would see anyway.
- **No new error text.** axios rejects a timeout with `ECONNABORTED` and no response, so `getApiError` already returns `CONNECTION_ERROR`, and the interceptor's 500 retry and 401 refresh don't trigger. The login page's "can't reach the server" branch (anything but 400/401/429) covers it too.
- **Pinned by a backend test.** `test_request_timeouts.py` reads the two constants from `src/constants/network.ts` (regex, like `test_budget_notice` reads its constant) and asserts the ordinary limit exceeds gunicorn's `--timeout` (read from `docker-entrypoint.sh`) by at least 10 s, and so every endpoint budget (`PROXY_DEADLINE_SECONDS`, `NOTIFICATIONS_BUDGET_SECONDS`, `FOLLOWED_RECS_BUDGET_SECONDS`, `LIBRARY_BUDGET_SECONDS`, `PUSH_BUDGET_SECONDS`), and the long one exceeds the ordinary one.

## Risks / Trade-offs

- [A write that times out may have landed on the server] → same as any dropped connection today; adds and removes are idempotent on the server (an existing entry comes back, a missing one is a no-op), and the next library reload shows the truth.
- [`npm run dev`'s `runserver` has no `--timeout`, so a pathological dev request could exceed 45 s] → only a missing budget would do that, which the existing budget pins already forbid.
- [A very slow uplink and a large photo could pass 180 s] → the upload fails with the connection message and can be retried; 5 MB at 180 s is under 0.25 Mbit/s.
