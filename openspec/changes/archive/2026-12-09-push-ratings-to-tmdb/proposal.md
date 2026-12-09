## Why

A rating reaches a connected TMDB account only when it is written. Ratings made before the user connected TMDB, while the connection needed reconnecting, or restored from a backup (bulk restores never push) never reach TMDB, and nothing offers to fix that (ideas.md 120, the mirror of the TMDB library import).

## What Changes

- In Edit Profile's TMDB section, a connected account (not needing reconnect) gets **"Send my ratings to TMDB"**. It first reads the account's TMDB ratings (the existing library read), then sends only the app ratings TMDB is missing or holds with a different score, showing "N to send" before it starts and progress while it runs.
- New endpoint `POST /api/tmdb-auth/push-ratings/` sends at most 2 ratings per request, each under the rating's per-title lock and `TMDB_CALL_DEADLINE`, so the request stays inside the endpoint budget; the browser loops at a steady pace, waits out a 429 and resumes from where it stopped.
- The server sends the rating as stored when the request runs, never a value from the browser, so a push can't overwrite a newer rating.
- A refused TMDB session marks the connection "needs reconnect" and stops the run with that message.
- Never deletes or changes a TMDB rating the app doesn't have.
- After a TMDB connect or reconnect, the same place offers the push beside the existing import.

## Capabilities

### New Capabilities
- `tmdb-rating-push`: sending the app's existing ratings to a connected TMDB account on request.

### Modified Capabilities

## Impact

- Backend: `tmdb_views.py` (`tmdb_push_ratings`, input serializer, `TmdbPushThrottle` scope `tmdb_push`), `ratings_views.py` (`_rating_lock` and the post call reused, not copied), `settings.py` throttle rate, `urls.py`; tests incl. a budget pin (`PUSH_TMDB_CALLS × TMDB_CALL_DEADLINE ≤ gunicorn --timeout − 10`).
- Frontend: `src/utils/tmdbRatingPusher.ts` (diff + paced loop over `readTmdbLibrary` results), `userApi` helper, a `TmdbPushModal` opened from Edit Profile's TMDB section; held while running; `sessionGuard()`.
- No migration. No new TMDB endpoint (the existing rating POST and account rated lists), so no new live check beyond the existing ones.
