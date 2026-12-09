## Context

`tmdb_proxy` (`tmdb_proxy_views.py`) reads `caches["tmdb"]`, fetches through `call_with_deadline(fetch, PROXY_DEADLINE_SECONDS, executor=PROXY_POOL)`, and stores a `200` body with the path's TTL (`cache_ttl`: 10 min / 24 h / 6 h). Both cache backends delete an expired entry when it's read (DatabaseCache's `get_many` collects expired keys and deletes them; LocMem does the same), so an expired entry can't be read back for a fallback. The `tmdb` alias is LocMem (1,000 entries) under `DEBUG` and the `tmdb_proxy_cache` DatabaseCache table (2,000 entries) in production. DatabaseCache culls past `MAX_ENTRIES` by dropping expired rows, then a third of the rest in key order (hashed keys, so effectively random). gunicorn runs 3 `gthread` workers × 8 threads; module-level state must be lock-guarded. `CORS_EXPOSE_HEADERS` is `("retry-after",)`. The frontend's TMDB client (`src/api/tmdb.ts`) has one axios instance with a response interceptor (401 retry, one 500 retry); every fetcher goes through `sharedGet`.

## Goals / Non-Goals

**Goals:**
- An outage shows saved data with one honest notice instead of errors everywhere.
- During an outage, proxy calls stop holding request threads for the full deadline.

**Non-Goals:**
- The backend's own TMDB calls (recommendations, notifications, backfill, rating sync): they keep their own failure handling and backoffs.
- A shared breaker across processes (three independent ones each need 5 failures; fine at this scale).
- Serving stale for per-user (credential) requests: they are never cached.
- Fetching ahead or warming the cache.

## Decisions

- **Entry format: `(fetched_at, zlib-compressed JSON)`, stored for 7 days.** Freshness is decided by the proxy (`now - fetched_at < cache_ttl(path)`), not by the backend's expiry, which becomes the 7-day retention. Compression (stdlib `zlib`, level 6) because a trimmed detail answer is still 85–158 KB and a DatabaseCache row pickles and base64-encodes it; JSON compresses about 5×. Decompressing on a hit costs well under a millisecond. Alternative: a second "stale" key per entry, which doubles writes and lets the two drift apart.
- **New key prefix (`tmdbproxy2:`).** The new image never reads an old-format entry and an older image never reads a new one, so a deploy or a rollback needs no cache flush: each side just misses once per path. Old entries expire within 24 hours or are culled. A value that still isn't the expected tuple (a bad blob) reads as a miss too.
- **`MAX_ENTRIES` 5,000 in production, 2,000 in dev.** Entries now live 7 days instead of up to 6 hours, so the same traffic holds more of them. With compression, a full table is roughly 5,000 × 10–30 KB. Culling stays random, which is acceptable: a culled entry costs one refetch, and only loses its fallback.
- **Which failures fall back to stale:** transport errors and deadline overruns (`requests.RequestException`), an unparseable body (`ValueError`), `5xx`, `429`, `401`/`403`. A `404` or another `4xx` is TMDB's real answer for that request and passes through. `401`/`403` with no saved copy stays the `502` it is today.
- **Breaker is a small lock-guarded class** in `tmdb_proxy_views.py` (`_Breaker`: `failures`, `open_until`, `probing`). `allow()` returns "call" (closed, or the one half-open probe) or "paused" (with seconds left); `record(ok)` updates the count. Counted failures: transport errors, timeouts and `5xx` only, matching the idea; a `429` or rejected key isn't an outage and has its own answer. A probe that ends in a non-counted outcome (`404`, `429`) closes the breaker, since TMDB answered. Thresholds as constants: `BREAKER_THRESHOLD = 5`, `BREAKER_PAUSE_SECONDS = 30`.
- **Paused answer without a copy is `503` + `Retry-After` + `{"error": ..., "code": "tmdb_unavailable"}`.** Distinct from `502` ("this call failed") so the frontend can tell "TMDB is out" from "this request broke". `Retry-After` is already exposed through CORS.
- **Breaker check before the fetch, after the cache read.** A fresh hit never touches the breaker; a stale-but-present entry is answered immediately while paused.
- **Frontend: one status store, one notice.** `src/utils/tmdbStatus.ts` holds `"live" | "saved"` with subscribe/getSnapshot. The response interceptor marks `saved` on `x-cache: STALE` or a `503` with code `tmdb_unavailable`, and `live` on any other TMDB answer that reached the proxy (`HIT`, `MISS`, `BYPASS`, or no header). `useTmdbStatus()` reads it through `useSyncExternalStore`. `TmdbStatusNotice`, mounted once in the shell above the routes, renders an antd `Alert` (`type="warning"`, `role="status"`, closable). Closing hides it until the status goes `live` and then `saved` again. Network errors (no response) don't change it: that's the user's own connection, which `CONNECTION_ERROR` already covers.
- **Session state:** the status is not account data, so it isn't reset on sign-out; it follows the next answer anyway.

## Risks / Trade-offs

- [A refused server key (`401`/`403`) is hidden behind stale data for up to 7 days] → still logged as a warning on every call, as today; pages without a saved copy still fail, so it shows.
- [Stale data looks current] → the shell notice, and stale copies are at most 7 days old.
- [Per-process breakers each send 5 calls before pausing] → 15 failing calls across 3 workers per 30 s, an acceptable load on a down TMDB.
- [Random culling drops entries that would have been fallbacks] → raises with the larger `MAX_ENTRIES`; a culled entry only costs a refetch.
- [LocMem in dev is per process] → `runserver` is one process; behaviour is the same.

## Migration Plan

Deploy as usual. The first request for each path after the deploy is a miss (new key prefix). Rollback: redeploy the previous image; it reads its own prefix only, so it never sees the new entries.

## Revised after code review (2026-12-09)

- **Retention by kind, not 7 days for all:** search pages are kept only while fresh (one-off queries would otherwise crowd the bounded table and get detail copies culled), other lists 1 day (`LIST_KEEP_SECONDS`), details and static data 7 days (`keep_seconds(path)`). Chosen by the user over "all lists fresh-only" and "7 days for all".
- **Breaker needs several paths:** 5 outage outcomes with no success between them, on at least 3 distinct paths (`BREAKER_MIN_PATHS`), so one title TMDB keeps failing on (or a client retrying it) can't pause TMDB for the whole process. A call still queued in the proxy pool at its deadline (`TMDBDeadlineExceeded.never_started`) and a request that can't be built (`ValueError`, answered 502) are the server's own errors and are `NEUTRAL`.
- **Status has a third value:** `unreachable` (a `503 tmdb_unavailable`: nothing saved) shows "Some pages can't load until it's back" instead of claiming saved data is shown. Only `MISS`/`BYPASS` mark TMDB live; a `HIT` is a still-fresh copy and leaves the status as it is.
