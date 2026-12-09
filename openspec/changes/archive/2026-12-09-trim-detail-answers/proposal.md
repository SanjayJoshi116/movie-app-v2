## Why

A movie or TV detail page loads everything in one appended TMDB call, and the proxy stores and returns TMDB's answer whole: about 290 KB for a popular title (measured: `movie/550` 294 KB, `tv/1396` 293 KB). Most of it is never shown: the page shows 15 cast members out of 75 to 348, the director out of 188 crew, and 10 backdrops, never posters or logos. `/api/` is served without gzip (BREACH), so every visit pays the full size uncompressed, cached or not, and every cached copy holds it. Idea 111 (B2, P1). It comes first because the next change (`tmdb-outage-fallback`) keeps cached answers for days.

## What Changes

- The proxy trims a movie or TV detail answer (`movie/<id>`, `tv/<id>`) before caching and answering it, keeping only what the pages read:
  - `images`: the first 10 backdrops; no posters, no logos.
  - `credits` (movie): the first 15 cast members in billing order, and only the crew whose job is Director.
  - `aggregate_credits` (TV): the first 15 cast members; no crew (the page names creators from `created_by`).
- Every other part (`watch/providers`, reviews, videos, recommendations, similar, release dates, external ids) and every other path passes through unchanged.
- Measured with these rules: `movie/550` 294 KB → 158 KB, `tv/1396` 293 KB → 85 KB.
- The live TMDB detail checks, which already go through the proxy, also assert the trimmed sizes, so they confirm a trimmed answer still carries what the detail pages and the Mark as Watched dialog read.

## Capabilities

### New Capabilities
<!-- none -->

### Modified Capabilities
- `tmdb-proxy-cache`: a served or cached response is no longer always TMDB's exact body; movie and TV detail answers are trimmed to what the app shows.

## Impact

- `backend/userdata/tmdb_proxy_views.py` (trim step between fetch and cache), `backend/userdata/tests/test_tmdb_proxy.py`, `backend/userdata/tests/test_tmdb_live.py`.
- No frontend change: the pages already take at most what is kept, and the shape guards in `src/utils/appended.ts` accept shorter arrays. A future section that shows more cast, crew or images must widen the trim rules too (noted in `CLAUDE.md`).
- No migration, no dependency. Entries already cached untrimmed are served until they expire (at most 6 hours).
