## Context

See proposal.md for motivation. Checked on 2026-12-07:

- The session is stored encrypted on `TMDBProfile` and used only server-side; the proxy bypasses its cache for `account` paths but has no session to send.
- TMDB v3 lists: `/account/{account_id}/rated/movies`, `/rated/tv`, `/watchlist/movies`, `/watchlist/tv`, 20 per page, each needing `session_id`. `/account` gives the account id. With a made-up session all of them answer `401` with `status_code` 3.
- `gunicorn --timeout` is 30; endpoint budgets are pinned at least 10 s under it, and each TMDB call goes through `call_with_deadline` (`TMDB_CALL_DEADLINE` is 10 s).
- `POST /api/ratings/bulk/` and `/api/watchlist/bulk/` are create-only, limited by `library_limits`, never sync to TMDB, and schedule one recommendations refresh. `bulkImport()` chunks at 500 entries or about 2 MB.
- `RatingEntry` accepts 0.5 to 10 in half steps; the bulk serializer rejects anything else and one bad entry fails its chunk.
- Imports take a `sessionGuard()` and report through `notAddedParts()`; import dialogs hold themselves and Edit Profile open while running.
- `TMDBCallbackPage` toasts and navigates to `/movies` after a connect.

## Goals / Non-Goals

**Goals:** bring over ratings and watchlist with the existing import machinery; keep the session server-side; stay inside the request budget.

**Non-Goals:** marking rated titles watched, a two-way or repeating sync, TMDB lists and favourites, episode ratings, pushing local ratings to TMDB (idea 120), changing what recommendations seed from (idea 141).

## Decisions

1. **One TMDB page per request, the browser loops.** `GET /api/tmdb-auth/library/?kind=<rated_movies|rated_tv|watchlist_movies|watchlist_tv>&page=N` answers `{page, totalPages, items}`. A whole-account fetch in one request can't fit any budget (a large account is hundreds of pages). Alternative: a background job with progress polling; rejected as far more machinery for a one-time action.
2. **The account id is stored on first use.** `TMDBProfile.tmdb_account_id` (nullable integer) is filled from `/account` the first time and cleared whenever the session changes. So a request makes at most two TMDB calls, 20 s against the 30 s timeout, pinned by a test like the other budgets, and one call thereafter.
3. **Items are cleaned on the server** into the bulk endpoints' own field names: `mediaId`, `mediaType`, `title`, `posterPath`, `voteAverage` and, for rated kinds, `userRating`. Lists are read through `tmdb_client.result_list`; a rating that isn't a half step between 0.5 and 10 drops that item; a blank title is sent blank (the app shows its fallback label); numbers go through the same finite-number rule as elsewhere. The browser never needs to know TMDB's shapes.
4. **Errors.** Not connected, or marked as needing reconnect: `409` with a message to connect first. Session refused by TMDB (`is_session_rejected`): the connection is marked and the answer is the same `409`. Any other TMDB failure: `502` with the generic message. `kind` or `page` out of range: `400`. Logs carry the exception type only, since the calls carry the session.
5. **Own throttle scope**, `tmdb_library` at 60/min on `UserRateThrottle`. The dialog asks at most one page per second, which also keeps well under TMDB's own limits, and waits out a `429`'s `Retry-After`.
6. **The dialog has three steps:** reading (a count that grows, cancellable), a summary (ratings found, watchlist titles found, how many are already in the library), and writing through `bulkImport()` to the two bulk endpoints with a `sessionGuard()`. It then reloads the ratings and watchlist contexts and shows added / already there / not added through `notAddedParts()`. Nothing is written if reading failed partway; the dialog offers to retry from the failed page.
7. **Entry points.** A button in Edit Profile's TMDB block when the connection is healthy, and after a successful connect the callback page navigates with a flag in router state that makes the app open the dialog once. The dialog is its own component so both can render it. Declining it is one click and it stays available from Edit Profile.
8. **No poster lookups.** TMDB's lists already carry poster and score, so `lookupImportPosters` isn't needed.

## Risks / Trade-offs

- [The success path isn't covered by automated live checks] → Unit tests use recorded shapes from TMDB's documentation; a manual run with a real connected account is a task, and its result is recorded in the change.
- [TMDB ignores or validates `account_id` differently than documented] → The id comes from TMDB's own `/account` answer for that session.
- [The import doesn't show up in For You] → Said in the proposal and the changelog; idea 141 is the follow-up.
- [A very large account takes minutes at one page a second] → Progress is shown and the read can be cancelled; nothing is written until it finishes.
- [Library limits] → The bulk endpoints fill up to the limit and report the rest as over the limit; the summary shows it.

## Migration Plan

One additive migration (a nullable integer). Rollback is dropping the column and the view.
