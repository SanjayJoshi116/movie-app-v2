## 1. Backend

- [x] 1.1 Refactor the rating post in `ratings_views.py` so a caller gets the outcome (sent / failed / session rejected) while `_sync_rating_to_tmdb` keeps its behavior
- [x] 1.2 `tmdb_push_ratings` view (`POST /tmdb-auth/push-ratings/`): input serializer (≤2 MediaIdentity items), usable connection or 409, per title `_rating_lock` + re-read + post stored value, rejected → `mark_needs_reconnect` + 409, answer `{sent, skipped, failed}`
- [x] 1.3 `TmdbPushThrottle` (`tmdb_push: 60/min`) in settings; URL in `urls.py`
- [x] 1.4 Tests: stored value sent (not request value), skipped when unrated, 409 without connection, rejected session marks reconnect, failure counted, 400s, budget pin vs gunicorn `--timeout`, lock taken

## 2. Frontend

- [x] 2.1 `pushTmdbRatings(items)` in `userApi.ts`
- [x] 2.2 `src/utils/tmdbRatingPusher.ts`: diff (`ratingsToPush(appRatings, tmdbRated)`) and paced loop (batches of 2, 1/s, 429 wait + resume, 409 stop, `shouldStop`); unit tests
- [x] 2.3 `TmdbPushModal`: read phase over `readTmdbLibrary` rated kinds, confirm with count / "already in sync", send phase with progress, summary, held + `onBusyChange`, sessionGuard
- [x] 2.4 Offer it in Edit Profile's TMDB section when connected and not needing reconnect; reload TMDB status after a 409

## 3. Tests and docs

- [x] 3.1 Jest: modal flows (nothing to send, partial, 429, 409, sign-out)
- [x] 3.2 TS e2e: push from Edit Profile with mocked library read and push endpoint
- [x] 3.3 CLAUDE.md: push endpoint, its budget pin and throttle beside the library import notes; ideas.md 120 status
- [x] 3.4 Run typecheck, lint, Jest (changed test files), backend pytest + ruff
- [x] 3.5 Touched e2e specs: run by CI, not locally
