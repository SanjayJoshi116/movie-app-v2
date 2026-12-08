## Why

Connecting a TMDB account only pushes new ratings to TMDB. Someone who already rated hundreds of titles there, or keeps a watchlist there, starts in CINE DB with nothing and has to enter it all again. The app holds the session needed to read that data (idea 94).

## What Changes

- A new backend endpoint returns one page of the connected TMDB account's rated movies, rated TV, movie watchlist or TV watchlist per request. The TMDB session never reaches the browser, so this can't go through the public TMDB proxy.
- An "Import from TMDB" dialog (from Edit Profile when connected, and offered right after a successful connect) reads those pages at a paced rate, shows how many ratings and watchlist titles it found, and on confirmation adds them through the existing bulk endpoints.
- Import is add-only: a title already rated or already on the watchlist is left as it is, and the summary reports added, already present and not added, like the other imports.
- TMDB and CINE DB use the same rating scale (0.5 to 10 in half steps), so scores are taken as they are. TMDB gives no rating date, so imported ratings are dated at the import.
- Imported ratings are not pushed back to TMDB (the bulk endpoint never syncs).
- Rated titles arrive as ratings only, not as watched: TMDB has no watch date, and inventing one would distort Stats. Recommendations read only watched titles today, so an import alone doesn't change For You; that needs idea 141 (B5), which is a separate change.
- Rated TV episodes are not imported.

Depends on `tmdb-connection-health`: a session TMDB refuses during the import marks the connection as needing reconnect.

## Capabilities

### New Capabilities

- `tmdb-library-import`: reading a connected TMDB account's ratings and watchlist and adding them to the library.

### Modified Capabilities

None.

## Impact

- Backend: `tmdb_client.py` (account id and account list calls), `tmdb_views.py` (new view, throttle), `urls.py`, `settings.py` (throttle rate), `models.py` (`TMDBProfile.tmdb_account_id`) with a migration, tests, a budget pin, `test_tmdb_live.py`.
- Frontend: a new `TmdbImportModal`, `ProfileModal.tsx`, `TMDBCallbackPage.tsx`, `userApi.ts`, Jest, e2e.
- No new dependency. The success path with a real TMDB account can only be checked by hand: the live checks have no session.
