## Context

`ratings_views._sync_rating_to_tmdb` posts one rating under `call_with_deadline(TMDB_CALL_DEADLINE = 10 s)` inside `_rating_lock` (session-level advisory lock per user and title); a refused session (`is_session_rejected`) calls `mark_needs_reconnect`. gunicorn runs with `--timeout 30`, and the endpoint budget pins require calls × deadline ≤ timeout − 10 = 20 s, so one request can make at most 2 TMDB calls. The library import already reads the account's rated lists a page per request (`GET /tmdb-auth/library/?kind=rated_movies|rated_tv`, `readTmdbLibrary` in the browser, one page a second, waits out 429).

## Goals / Non-Goals

**Goals:** send only what differs; never send a stale value; stay inside the request budget; reuse the import's read and pacing.

**Non-Goals:** pushing the watchlist; deleting TMDB ratings the app lacks; automatic push on connect (it is offered, not run); a background job.

## Decisions

- **Diff in the browser, from the existing read.** The app's ratings are in `RatingsContext`; TMDB's come from `readTmdbLibrary(["rated_movies", "rated_tv"])`. Compare by `titleKey` and score. Alternative (server-side diff) would need the server to page through TMDB within one request — impossible inside the budget for large accounts.
- **The request names titles only** (`{"items": [{"mediaId", "mediaType"}]}`, ≤ `PUSH_BATCH = 2`). Under `_rating_lock` the view re-reads the user's `RatingEntry`; missing → `skipped`; else post its `user_rating` via the same call `_sync_rating_to_tmdb` uses, refactored so the push gets the outcome (sent / failed / rejected) instead of only a log line. Sending stored values means a re-rate during the run wins by construction, and the lock orders it with the rating write's own sync.
- **Session rejected** → `mark_needs_reconnect` on the request thread and `409 {error: TMDB_CONNECT_FIRST}`; the remaining titles of that request aren't sent. Other failures (timeout, 5xx, transport) count as `failed` per title, answer 200 `{sent, skipped, failed}`.
- **Budget pin**: `PUSH_TMDB_CALLS = PUSH_BATCH` and `PUSH_BUDGET_SECONDS = PUSH_TMDB_CALLS * TMDB_CALL_DEADLINE`, pinned by a test at ≤ gunicorn `--timeout` − 10, like `test_tmdb_library`.
- **Throttle**: `TmdbPushThrottle(UserRateThrottle)`, scope `tmdb_push: 60/min`, matching the client's one request per second.
- **Client loop** `pushRatings(titles, { onProgress, shouldStop })` in `src/utils/tmdbRatingPusher.ts`: batches of 2, `PAGE_INTERVAL_MS` between requests, 429 → wait `Retry-After` (shared `MAX_RATE_LIMITED_TRIES`), resume from the failed batch; 409 → stop with the reconnect message and reload the TMDB status. `sessionGuard()` taken at start; `SessionEndedError` ends silently.
- **UI**: `TmdbPushModal` beside `TmdbImportModal` in Edit Profile's Data & TMDB tab; it reports busy through `onBusyChange` so Edit Profile holds too (as the import does). Two phases: reading ("Checking your TMDB ratings…"), then confirm "Send N ratings", then sending with progress.

## Risks / Trade-offs

- [500 ratings ≈ 250 requests ≈ 4–5 minutes] → progress, held dialog; typical accounts are far smaller, and the diff skips what's already there.
- [TMDB's read lags a just-sent rating] → irrelevant: the diff is taken once before sending.
- [TMDB rating scale] → both sides use 0.5–10 in half steps; no conversion.
