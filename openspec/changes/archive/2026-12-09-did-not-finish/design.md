## Context

The app has exactly one "is this watched" flag (`WatchedContext`), and CLAUDE.md forbids a second one; the shelf must be a separate collection, not a state on `WatchedEntry`. Every collection follows one pattern: model with `unique_together` and a `(user, -date, -id)` index in `Meta.indexes`, `library_limits` entry, `get_or_create` single add, `bulk_import()` bulk add, clear-library raw delete (pinned by `test_clear_library`), a backup CSV, a hook with inflight slots, `guardedReload`, session checks, `hasLoaded`. Recommendations build one `SeedData` per refresh from `_seeds(user)` and exclude watched + rated titles per compute. Rated ≤ 4 titles are already excluded from taste clusters; the shelf only needs exclusion.

## Goals / Non-Goals

**Goals:** a full first-class collection that keeps Watched's meaning; recommendation exclusion; backup and clear parity.

**Non-Goals:** a "still watching?" prompt (idea 13); a reason or progress field ("stopped at S2E3"); Stats sections about abandoned titles; abandoning from cards or multi-select (can follow once 118 lands).

## Decisions

- **Model `AbandonedEntry`** (`abandoned_at` default now, title ≤500, nullable poster ≤500, `vote_average` float default 0). Name "abandoned" in code, "Didn't finish" in UI. Alternative (a flag on `WatchlistEntry`) fails for titles never on the watchlist and would vanish with a watchlist clear.
- **Mutual exclusion server-side.** `watched_list` POST and `bulk_watched` delete `AbandonedEntry` rows for the titles they add, in their transaction (bulk: one `DELETE … WHERE (media_id, media_type) IN …` for inserted keys via `after_create`). The shelf's single add checks `WatchedEntry` existence inside its transaction and raises a 400; its bulk path excludes watched keys before insert (counted as `skipped`). Client hooks: after a successful watched add, the abandoned hook drops the title locally (the watched hook calls a shared `onWatchedAdded` from the context), and bulk watched imports reload the shelf.
- **Backup order**: `didnt_finish.csv` restores after `watched.csv`, so a title present in both ends watched only.
- **Recommendations**: `_seeds(user)` also returns the abandoned key set; seeds whose key is in it are dropped (watched can't overlap; rated-only seeds can); `SeedData` carries `excluded_keys` = watched ∪ rated ∪ abandoned, and every compute's candidate filter reads that one set (replacing the local `watched_set` builds). Shelf writes call `schedule_refresh(user.id)` (data-change trigger, `rerun_if_running=True` semantics through the signal path) via `post_save`/`post_delete` signals like `WatchedEntry`, with the bulk path calling it once in `after_create`. Clear-library already schedules one refresh.
- **Clear**: raw delete in `clear_library` before/with the others; `test_clear_library`'s model pin list gains the model (so a future FK to it is caught).
- **Limit**: `LIMITS["abandoned"] = (20_000, "Your Didn't finish shelf is limited to {:,} titles.")`.
- **Frontend**: `useAbandoned` mirrors `useWatchlist` (add/remove explicit, no toggle; `runExclusive` for clear-only paths); `AbandonedProvider` mounted beside the other library providers; `DidNotFinishPage` on `FilterBar` + `useLibraryFilters` (`keyPrefix: "didntFinish"`) + `MediaGrid` + `LibraryItemCard`, `usePageTitle("Didn't finish")`; route `/watched/didnt-finish` (nav section stays Watched via `navSection`). The detail-page action is a button with its own small confirm dialog (watchlist checkbox), holding while saving.
- **e2e base**: the new library load (`/api/abandoned/**`) goes into `mockAuthedBase` and `mock_base_django_routes` as `paginated([])`, otherwise every authenticated test fails on the strict catch-all.

## Risks / Trade-offs

- [Another collection to keep in step (limits, clear, backup, Danger Zone, e2e base)] → the tasks list each; CLAUDE.md's rule "a new user-owned collection joins the clear, the backup and the Danger Zone's text together" is followed.
- [Watched add now writes a second table] → one indexed delete by key; negligible.
- [Existing recommendation rows still show a just-shelved title until the refresh lands] → the refresh is scheduled immediately; same lag as a rating write.

## Migration Plan

One migration creating the table and index (generated, not hand-written). Rollback drops the table; backups with `didnt_finish.csv` still import on older code (unknown file ignored).
