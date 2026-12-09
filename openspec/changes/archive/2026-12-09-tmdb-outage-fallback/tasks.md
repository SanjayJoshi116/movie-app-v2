## 1. Stored entries and stale fallback (backend)

- [x] 1.1 `tmdb_proxy_views.py`: store a `200` answer as `(fetched_at, zlib.compress(json))` with a 7-day timeout (`STALE_KEEP_SECONDS`), under a new key prefix (`tmdbproxy2:`) so old and new images never read each other's entries; read it back as `(body, age)`, treating anything else (a bad blob) as a miss
- [x] 1.2 Decide freshness from `age < cache_ttl(path)`: fresh → `X-Cache: HIT` as today; stale → refetch
- [x] 1.3 On a failed refetch (`RequestException`, `ValueError`, `5xx`, `429`, `401`/`403`) with a saved copy, answer the copy with `200` and `X-Cache: STALE`; keep `404`/other `4xx` and the no-copy answers exactly as today; never overwrite a saved copy with a failure
- [x] 1.4 `settings.py`: production `tmdb` alias `MAX_ENTRIES` 5,000 and dev 2,000, comment updated (7-day retention, compressed bodies); `CORS_EXPOSE_HEADERS` gains `x-cache`

## 2. Circuit breaker (backend)

- [x] 2.1 Add a lock-guarded `_Breaker` (`BREAKER_THRESHOLD = 5`, `BREAKER_PAUSE_SECONDS = 30`): consecutive counted failures (transport error, timeout, `5xx`) open it; after the pause exactly one request probes; a probe success or a non-counted answer closes it, a counted failure reopens it
- [x] 2.2 In `tmdb_proxy`: after the cache read, ask the breaker; while paused answer a saved copy as `STALE`, else `503` with `Retry-After` (seconds left, rounded up) and `{"error": "TMDB can't be reached right now.", "code": "tmdb_unavailable"}`; record each upstream outcome
- [x] 2.3 `backend/conftest.py`: reset the breaker in the autouse fixture that empties the TMDB caches

## 3. Backend tests

- [x] 3.1 `test_tmdb_proxy.py`: stale entry + TMDB down / `5xx` / `429` / `401` → `200` + `STALE` with the saved body; `404` → `404`; no copy → `502` as before; entry over 7 days old not served; a refetch success replaces the copy
- [x] 3.2 A bad value under the new key reads as a miss and is replaced; the key prefix differs from the old one
- [x] 3.3 Breaker: 5 connection failures pause; paused request with a copy → `STALE`, without → `503` + `Retry-After` + code, TMDB not called; after the pause one probe goes out (others still paused); probe success resumes, probe failure re-pauses; five `404`s don't pause; a fresh hit doesn't reset the count
- [x] 3.4 `CORS_EXPOSE_HEADERS` includes `x-cache` (settings test or response header check under a cross-origin request)

## 4. Frontend notice

- [x] 4.1 `src/utils/tmdbStatus.ts`: `"live" | "saved"` store with `markTmdbLive()`, `markTmdbSaved()`, subscribe/getSnapshot; `useTmdbStatus()` hook over `useSyncExternalStore`
- [x] 4.2 `src/api/tmdb.ts` response interceptor: `x-cache: STALE` → saved; `503` with `code: "tmdb_unavailable"` → saved (then reject as now); any other proxy answer → live; no response → unchanged
- [x] 4.3 `src/components/TmdbStatusNotice.tsx`: antd `Alert` (`type="warning"`, `role="status"`, closable) with "TMDB can't be reached right now. Showing saved data, which may be out of date."; closed state cleared when the status goes live; mount once in `App.tsx`'s shell above the routes; check the layout at the three breakpoints (no overflow at 360 px, sidebar unaffected)
- [x] 4.4 Jest: interceptor sets the status for STALE, MISS, HIT, a `503` with the code, a plain `502` (unchanged) and a network error (unchanged); notice shows once, hides on live, stays closed until live → saved again
- [x] 4.5 e2e (`e2e/tmdb-outage.spec.ts`): a browse request answered with `X-Cache: STALE` shows the grid and one notice; a later fresh answer hides it

## 5. Docs and checks

- [x] 5.1 `CLAUDE.md` (TMDB proxy paragraph): entry format and 7-day retention, stale fallback rules, breaker constants and per-process scope, `X-Cache` exposed, the notice reads status only through `tmdbStatus`; `docs/ARCHITECTURE.md` rationale bullet
- [x] 5.2 Run `npm run typecheck`, `npm run lint`, Jest, `ruff check backend/`, `makemigrations --check --dry-run`, backend pytest (`DEBUG=True`), and the touched e2e specs
