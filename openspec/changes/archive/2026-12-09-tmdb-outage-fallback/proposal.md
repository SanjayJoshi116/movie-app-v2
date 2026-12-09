## Why

When TMDB can't be reached, every proxied call is a `502`, even for a title the proxy fetched an hour ago: browsing, detail pages and search all show errors. Some networks also reset a good share of connections to TMDB. And in an outage each proxy call holds a request thread for up to `PROXY_DEADLINE_SECONDS` (20 s); a browser opens about six connections per origin, so one page's stalled TMDB calls also hold back that user's own library calls behind them. Ideas 43 (★) and 106 (B2, P1), built together because the circuit breaker answers from the same saved copies. Builds on `trim-detail-answers`, which makes the saved copies small enough to keep for days.

## What Changes

- The proxy keeps each successful answer for 7 days. It is still fresh for its current lifetime (10 minutes, 6 hours or 24 hours by path); after that the next request refetches it.
- When a refetch fails (TMDB unreachable, a timeout, a `5xx`, a `429`, or TMDB refusing the server's key), the proxy answers the saved copy with `X-Cache: STALE` instead of an error. A `404` and other `4xx` answers pass through as before. Without a saved copy, failures answer as today.
- Circuit breaker: after 5 consecutive upstream failures (connection errors, timeouts, `5xx`; never `404`, `429` or a rejected key), the proxy stops calling TMDB for 30 seconds. Meanwhile it answers a saved copy (`STALE`) when it has one, else `503` with `Retry-After` and code `tmdb_unavailable`. After the pause one request is let through as a probe: success closes the breaker, failure pauses again. Per server process, lock-guarded.
- Saved copies are stored compressed, and the production proxy cache holds up to 5,000 entries (from 2,000).
- `X-Cache` is exposed to cross-origin clients (CORS).
- The frontend reads the header in one place (the TMDB client) and the app shell shows one notice, "TMDB can't be reached right now. Showing saved data, which may be out of date.", while answers come back stale or unavailable, until a fresh answer arrives. Not one notice per page.

## Capabilities

### New Capabilities
<!-- none -->

### Modified Capabilities
- `tmdb-proxy-cache`: answers are kept past their fresh lifetime and served when a refetch fails; a breaker pauses calls to TMDB after repeated failures; the failure-not-cached rule allows serving an older success.
- `load-states`: the app shows one notice while TMDB data is saved, not live.

## Impact

- Backend: `tmdb_proxy_views.py` (stored entry format, stale fallback, breaker), `cinedb/settings.py` (`tmdb` cache `MAX_ENTRIES`, `CORS_EXPOSE_HEADERS`), `backend/conftest.py` (reset the breaker between tests), `test_tmdb_proxy.py`.
- Frontend: `src/api/tmdb.ts` (response interceptor reads `X-Cache` and the `503` code), a small status store and hook, a `TmdbStatusNotice` in the shell (`App.tsx`), Jest tests, one e2e spec.
- Saved copies use a new cache key prefix, so entries cached before the deploy are refetched once, and a rollback never reads the new ones.
- No migration (the cache table exists), no dependency (`zlib` is stdlib).
