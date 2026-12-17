## Context

`WatchedEntry` is one row per title (`unique_together user, media_id, media_type`) carrying the first watch: `watched_at`, `watched_tz`, `runtime_minutes`, `platform`. Everything that asks "is it watched" reads it, on the server (recommendations, shelves, notifications) and in the browser (`WatchedContext` only). `MarkWatchedModal` collects date, zone handling, runtime (prefilled through `prefillRuntime`) and platform for every mark-watched action. Unmarking is instant with Undo (`useUndoableRemoval`). Stats (`stats_views.py`) reads all of the user's `WatchedEntry` rows and builds monthly activity, the daily heatmap (per `entry_day`) and Hours Watched. The Letterboxd export writes one diary row per watched movie.

## Goals / Non-Goals

**Goals:**
- Later viewings as their own collection, read only where the spec asks; `WatchedEntry` and `WatchedContext` untouched.
- Every user-owned-collection rule (backup, clears, cross-tab, limits, Danger Zone).

**Non-Goals:**
- A full diary (company, place, mood, rating history): dropped in review.
- Changing which viewing is "the" watch, or editing a rewatch's details after saving (remove and log again).
- On this day and Up Next reading rewatches.
- Rewatches from imports: no source the app imports carries them (IMDb has none, the TMDB import has no dates).

## Decisions

**`Rewatch` model.** Fields: `user`, `media_id`, `media_type`, `watched_at` (default now), `watched_tz` (as `WatchedEntry`), `runtime_minutes` (nullable, same check constraint), `platform` (nullable, 100). Unique on `(user, media_id, media_type, watched_at)`, which makes a second restore a no-op. Indexes `(user, -watched_at, -id)` for the paginated list and `(user, media_id, media_type)` for per-title reads and the removal cascade. No foreign key to `WatchedEntry`: the app keys titles by `(media_id, media_type)` everywhere, and the cascade is explicit (below). Migration `0052_rewatches`.

**Writes require the title watched.** `POST /api/rewatches/` checks, in the same transaction, that the user has the `WatchedEntry`, and answers 400 otherwise. It goes through `library_limits.get_or_create()` (`rewatches`: 20,000), with the zone from `X-Timezone` through `timezones.py` like a watch. The time is the device's choice, as in Mark as Watched; never in the future (the bulk timestamp skew applies). `DELETE /api/rewatches/<pk>/` is owner-checked. `POST /api/rewatches/bulk/` restores through `bulk_import(limit=…)`, skipping and counting rows whose title isn't watched.

**Removal cascade on the server.** Deleting a `WatchedEntry` (single, bulk-remove, watched clear) deletes that title's rewatches in the same transaction. That makes "Undo restores the watch" safe only for titles without rewatches, which is why the client asks first when there are some (decided with the owner: a confirmed removal needs no Undo).

**Reading.** `GET /api/rewatches/` is paginated (newest first, `-id` tiebreak) with optional `mediaId`/`mediaType` filters. A `useRewatches` hook on `useLibraryCollection` (quiet reload, `createInflight`) loads the whole list lazily, only on the Watched page and the detail page, and derives counts per `titleKey()`. The detail page's header shows "Watched 3×" with a viewings popover. The Watched card shows a small "3×" tag and a "Viewings" action listing the days (`formatWatchedDate` per viewing zone) with Remove on each rewatch.

**Unmark confirm.** `useTitleActions` and the Watched page's unwatch path check the title's rewatch count. With rewatches, they open a `ConfirmIconButton`-style confirm ("Also removes 2 rewatches") and remove without Undo. Without, they keep `useUndoableRemoval`. When the count isn't loaded yet, the hook waits for it rather than guessing.

**Stats.** `stats_views.stats` also reads the user's rewatches (one query). Monthly activity, `daily_counts` (by `entry_day` with each rewatch's zone) and `total_runtime_minutes` / `runtime_missing` include them. A `rewatch_count` joins the answer. Totals, genres, scores and platforms stay per title. The shape change is additive; the mock-shape test pins it.

**Letterboxd.** `letterboxdRows` adds a row per rewatch of a movie with `WatchedDate` from its day and a `Rewatch: true` column (Letterboxd's import reads it). The first watch's row gets `Rewatch` empty. Ratings and reviews stay on the first row only.

**Account plumbing.** The collection joins `collectionsForWrite` and `CrossTabSync`, `clear_library`, the backup (`rewatches.csv`: `tmdb_id,type,watched_at,watched_tz,runtime_minutes,platform`, restored after `watched.csv`), `AccountSnapshot`, `diffBackup`, `pickedContents`, and the Danger Zone text.

**As built.** Details that differ from the plan above:
- The unique constraint's `(user, media_id, media_type)` prefix serves the per-title reads and the removal, so there is no separate index for them.
- The unmark confirm lives in `unwatch` (`useUndoableRemoval`, through `useRewatchLoss`), so every place that unmarks asks: detail pages, poster cards, For You and the Watchlist, not only the detail and Watched pages. Where the rewatches aren't loaded, it asks the server for that one title's count; if that fails, nothing is removed.
- The detail page and the Watched card share one viewings dialog instead of a popover, so Remove can hold it while it runs.
- The bulk restore counts titles that aren't watched as `notAllowed`, apart from `skipped`, so the result can say why.
- "First watch" (the viewings list, the Letterboxd rewatch flag, the row with the rating) is the earliest viewing by date, so an older one can be logged after the title was marked watched. `WatchedEntry` itself never changes.
- `Rewatch` is written as `true`: Letterboxd documents a Boolean, and nothing says it takes "Yes". No real import was tried.
- Until the rewatches have loaded, counts are unknown and not shown; logging one then loads them all again.
- The Letterboxd export reads the rewatches first when they hadn't loaded, and exports nothing if that fails.

## Risks / Trade-offs

- [Two places say "watched on"] → The first watch stays the title's watch everywhere; rewatches are labelled as such, and the viewings list orders all of them by day.
- [Stats load grows] → One more indexed query per Stats request; at the 20,000 cap it is the size of the watched read already done.
- [Confirm vs Undo inconsistency] → Only titles with rewatches ask; the dialog says why.
- [Restore order] → Rewatches restore after watched, so their titles exist; rows that still have no watch are reported as skipped, never stored orphaned.

## Migration Plan

`0052_rewatches` creates the table. Rollback: drop it. Watched data never changed, and older backups don't carry the file.
