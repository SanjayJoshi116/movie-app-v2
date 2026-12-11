## Why

A new account opens Watched, Watchlist, Lists and Stats to generic text ("click the eye icon") and at most one "Browse" button, while the fastest starts (importing a CSV, importing from a connected TMDB account, rating trending titles on `/welcome`, importing a list) are hidden in Edit Profile or on other pages (ideas.md F3, idea 204).

## What Changes

- Each of the four empty states offers its fastest ways to start, as buttons inside the existing `Empty` block. Copy and links only, no new data.
  - **Watched:** Browse movies; Import from CSV (opens the existing Watched CSV import dialog in place); Import from TMDB (opens the TMDB import dialog) when the account is connected to TMDB.
  - **Watchlist:** Browse popular; Import from TMDB when connected; Restore a backup (opens Import All).
  - **Lists:** Create a list (exists); Import a list from CSV (already on the page, repeated in the empty block); a line on saving a movie's collection as a list from its detail page.
  - **Stats:** Rate a few titles (`/welcome`); Import watched history from CSV; Browse movies.
- The TMDB entry appears only once the connection status is known to be connected (one `GET /tmdb-auth/status/`, and only while the page is empty). Unknown or failed → hidden, never a dead button.
- A small shared `StartEmpty` component, so the four pages lay out the same way.
- Dialogs opened from an empty state follow the existing import rules (they hold while running, the library reloads after).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `load-states`: empty library pages offer ways to start.

## Impact

- New `src/components/StartEmpty.tsx`; `WatchedPage.tsx`, `WatchlistPage.tsx`, `ListsPage.tsx`, `StatsPage.tsx` empty branches; the import dialogs (`CSVUploadModal`, `TmdbImportModal`, `CSVImportAllModal`) are mounted from those pages only while open.
- No backend change. E2E: empty-state specs need a mock for `tmdb-auth/status/` where the TMDB entry is checked.
