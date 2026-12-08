## 1. Backend

- [x] 1.1 Confirm `tmdb-connection-health` is implemented (the `needs_reconnect` flag and `is_session_rejected`); this change builds on both
- [x] 1.2 Add `tmdb_account_id = IntegerField(null=True, blank=True)` to `TMDBProfile`, generate the migration, and clear the field wherever the stored session changes (connect, disconnect)
- [x] 1.3 Add `tmdb_client.get_account(session_id)` and `tmdb_client.get_account_list(account_id, kind, session_id, page)` on the shared session
- [x] 1.4 Add `tmdb_library` in `tmdb_views.py` (`GET`, `IsAuthenticated`, `TmdbLibraryThrottle` on `UserRateThrottle`): validate `kind` and `page` through an input serializer, answer `409` when not connected or marked, fetch the account id when missing, then the page, each through `call_with_deadline(…, TMDB_CALL_DEADLINE)`; store the account id on the request thread
- [x] 1.5 Clean the page into `mediaId`, `mediaType`, `title`, `posterPath`, `voteAverage`, `userRating` (rated kinds only) using `result_list`; drop entries with a bad id or rating; a body without a result list is a failure
- [x] 1.6 Map errors: session refused marks the connection and answers `409`, other TMDB errors and deadlines answer `502` with the generic message, logs carry the exception type only
- [x] 1.7 Add the `tmdb_library: 60/min` rate in `settings.py` and route `tmdb-auth/library/` in `urls.py`
- [x] 1.8 Tests: each kind's shape, bad kind and page, not connected, marked, session refused marks, key refused doesn't, deadline gives `502`, bad entries dropped, account id fetched once and cleared on reconnect, another user's request never uses someone else's session, throttle, and the budget pin (two calls × deadline at least 10 s under the gunicorn timeout)
- [x] 1.9 Live checks in `test_tmdb_live.py`: `/account` and one account list with a made-up session answer `401` with `status_code` 3

## 2. Frontend

- [x] 2.1 Add `getTmdbLibraryPage(kind, page)` to `userApi.ts` with its response type
- [x] 2.2 Add a paced reader (one page a second, waits out a `429`'s `Retry-After`, stoppable, resumable from the failed page), reusing `pacedLookup` where it fits, with unit tests
- [x] 2.3 Load the `frontend-design` skill, then build `TmdbImportModal`: reading with a running count, summary (found, already in the library), writing through `bulkImport()` to `/ratings/bulk/` and `/watchlist/bulk/` with a `sessionGuard()`, result through `notAddedParts()`; held open while writing and reporting `onBusyChange`
- [x] 2.4 Reload the ratings and watchlist contexts after a write, and report a reload failure as the other import dialogs do
- [x] 2.5 Offer it from `ProfileModal.tsx` when the connection is healthy, and from the connect flow: `TMDBCallbackPage` navigates with a typed router-state flag that opens the dialog once
- [x] 2.6 Jest tests: reading across kinds and pages, `429` wait, failed page with Retry and nothing written, cancel, add-only summary, session ending mid-run, not offered when marked or disconnected

## 3. Verify

- [x] 3.1 Add e2e coverage with mocked library pages (field names as the API sends them): the full flow from Edit Profile, and the offer after the callback page
- [x] 3.2 ~~Run it once by hand against a real connected TMDB account with ratings and a watchlist, and note the result in the change before archiving~~ Skipped 2026-12-08: no TMDB account available. The success path against real TMDB is untested; unit tests use TMDB's documented shapes, and the live checks cover only the refused-session answers.
- [x] 3.3 Run `npm run typecheck`, `npm run lint`, Jest, the touched e2e, backend pytest, `RUN_LIVE_TMDB=1 pytest -m live_tmdb`, `ruff check backend/` and `makemigrations --check --dry-run`
- [x] 3.4 Update `README.md`, `docs/ARCHITECTURE.md`, `CLAUDE.md` (the new budget pin and throttle scope), `CHANGELOG.md` and mark idea 94 in `ideas.md`, noting that For You needs idea 141
