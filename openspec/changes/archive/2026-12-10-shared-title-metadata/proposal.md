## Why

An imported watched title costs two TMDB calls from the user's 1,000-a-day budget: `metadata_backfill` fetches `/movie/{id}` for genres, language and year, and the recommendations cache fill fetches the same details again with credits for `TMDBMediaCache` (the double fetch deferred in `fix-recs-sweep-b5`). A 2,000-title import therefore takes four days of budget to settle instead of two, and the Stats and For You "more tomorrow" notes last twice as long (idea 156).

## What Changes

- `TMDBMediaCache` also stores original language, release year and whether TMDB said the title doesn't exist, all from the details call it already makes.
- The metadata backfill copies genres, language and year from a fresh cache row before it asks TMDB, so a title the recommendations fill already fetched costs nothing more.
- When the backfill does fetch, it makes the cache fill's request (details plus credits) and stores both the watched entry's metadata and the cache row, so a title Stats fetched first costs the recommendations fill nothing.
- The personalized compute reads the filled cache rows before it backfills, so within one refresh every title is fetched at most once.
- The columns stay on `WatchedEntry`: Stats reads them per entry, the browser already supplies them on a normal mark-watched, and moving them would put a join without a foreign key into every Stats query.

## Capabilities

### New Capabilities

### Modified Capabilities
- `title-metadata`: adds a requirement that one TMDB fetch per title serves both the metadata backfill and the title-details cache, including a not-found answer.

## Impact

- `backend/userdata/models.py` (`TMDBMediaCache`: `original_language`, `release_year`, `not_found`), one migration, `tmdb_client.get_details_with_cast` (returns the new fields; guarded genre parse), `recommendations._store_media_cache` / `_fetch_media_details`, `metadata_backfill.py` (copy step, fetch through the cache call), `_compute_personalized` (rows before backfill).
- No API or frontend change. The daily budget and per-run caps are unchanged; fewer grants are taken.
- If `db-check-constraints` lands first, the new `release_year` column gets the same rule as `WatchedEntry`'s.
