## 1. Limits and clients

- [x] 1.1 Add `src/constants/network.ts` with `REQUEST_TIMEOUT_MS` (45 000) and `LONG_REQUEST_TIMEOUT_MS` (180 000), each with a comment naming what it must stay above
- [x] 1.2 `src/api/userApi.ts`: `timeout: REQUEST_TIMEOUT_MS` on `userApi` and `publicApi`; keep logout's 5 s and refresh's 10 s overrides
- [x] 1.3 `src/api/tmdb.ts`: the same default on the TMDB client
- [x] 1.4 Long calls pass `LONG_REQUEST_TIMEOUT_MS`: `postBulkChunks`, `bulkRemove`, `uploadAvatar`, `clearLibrary`, and a new `deleteAccount(password)` helper that replaces `ProfileModal`'s inline `userApi.delete("/auth/delete-account/", …)`

## 2. Tests

- [x] 2.1 Jest (`src/api/__tests__/`): both clients and the TMDB client carry the default; the long calls pass the long limit; a timed-out request (`ECONNABORTED`, no response) gives `CONNECTION_ERROR` from `getApiError` and frees an inflight slot so a repeat starts a new request; update any test that mocked the inline account deletion
- [x] 2.2 `backend/userdata/tests/test_request_timeouts.py`: reads both constants from `src/constants/network.ts`; ordinary ≥ gunicorn `--timeout` + 10 and above every endpoint budget; long > ordinary
- [x] 2.3 `npm run typecheck`, `npm run lint`, `ruff check backend/`, and the changed test files

## 3. Docs

- [x] 3.1 CLAUDE.md (API clients: default and long limits, new calls inherit the default, long ones pass the override; the pin), `docs/ARCHITECTURE.md` (why two limits and why above the budgets), README test list
