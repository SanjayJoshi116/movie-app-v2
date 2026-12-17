## Why

A title can be watched once in the app: `WatchedEntry` is one row per title, holding the first watch. Watching a favourite again leaves no trace, so Stats undercounts hours and activity, and "how many times have I seen this?" has no answer (idea 20, P3).

## What Changes

- A watched title can log **rewatches**: each with its date, time zone, runtime and platform, through the same Mark as Watched dialog ("Log a rewatch").
- The detail page and the Watched page say "Watched 3×" and list the dates; a rewatch can be removed on its own.
- The first watch stays as it is. Watched status, recommendations, the Didn't finish shelf and every "is it watched" check are unchanged.
- Unmarking a title that has rewatches asks first ("Also removes 2 rewatches"), with no Undo. Without rewatches it stays instant with Undo.
- Stats counts every viewing in monthly activity, the daily heatmap and hours watched, and shows how many rewatches there were. Titles and genres still count each title once.
- The Letterboxd export lists rewatches as diary rows marked as rewatches.
- Rewatches are a new user-owned collection: backup and restore, the library and watched clears, the Danger Zone text, cross-tab sync and the limits.
- New endpoints under `/api/rewatches/` (list, add, remove, bulk restore). Adds a migration.

## Capabilities

### New Capabilities
- `rewatches`: logging, showing and removing later viewings of a watched title, and how they belong to the account.

### Modified Capabilities
- `watch-stats`: activity, heatmap and hours count every viewing; a rewatch count; titles and genres count once.
- `data-backup`: the backup gains the rewatches.

## Impact

- Backend: a `Rewatch` model and migration (`0052`), `rewatch_views.py`, URLs, `library_limits` (`rewatches`), watched removal paths (single, bulk, clear) also removing the title's rewatches, `clear_library`, `stats_views.py`, a throttle-free CRUD like the other library collections.
- Frontend: `useRewatches` on `useLibraryCollection`, `MarkWatchedModal` in a rewatch mode, `useTitleActions` / `DetailHeader` (count, Log a rewatch, the unmark confirm), `WatchedPage` cards and a viewings dialog, `StatsPage`, `letterboxdExport.ts`, `backup.ts`, `backupDiff.ts`, `crossTabSync.ts`, the Danger Zone text.
- Tests: pytest for the model rules, removal cascade, stats counts and restore; Jest for the dialog mode, counts, confirm and export rows.
