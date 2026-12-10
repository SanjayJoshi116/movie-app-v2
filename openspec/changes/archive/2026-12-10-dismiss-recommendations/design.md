## Context

`MutedTitle` (`mute-notification-items`) is the template: a small per-user table, `library_limits.get_or_create`, `bulk_import`, raw-delete clear, a lazy hook, `muted.csv`. Recommendation candidates are filtered by `SeedData.excluded_keys`; `watchlist-in-recs` adds `_serve_sections`, a serve-time filter over the stored row. The page holds its sections in state and saves a session snapshot on unmount (`saveSessionCache`).

## Goals / Non-Goals

**Goals:** a dismissal works at once, survives refreshes, is reversible and reviewable, and follows every collection convention.

**Non-Goals:** dismissing from browse grids, search or detail pages (recommendations are where unwanted titles recur); learning from dismissals (genre penalties) — a dismissal says "not this title", not "not this genre"; dismissing followed-people cards (the mute does that).

## Decisions

- **A table**, `DismissedRecommendation(user, media_id, media_type, title, dismissed_at)`, `unique_together(user, media_id, media_type)`, `Meta.indexes` `(user, -dismissed_at, -id)` matching the list's `order_by`. Title stored for the hidden list, cut to 500 code points, shown through `mediaLabel`.
- **Limit 5,000** (`library_limits` `dismissed`). Larger than mutes (1,000) because recommendations surface far more titles than notifications; small enough that loading all keys for a compute is cheap.
- **Exclusion:** `SeedData.excluded_keys |= dismissed keys` (compute), and `_serve_sections` drops dismissed items in the same pass as watchlist ones (one query each, filtered to the row's ids). No refresh is scheduled: the serve-time filter gives the effect, and a refresh would cost ~20 TMDB calls per click.
- **Endpoints** under `recommendations/dismissed/` (list paginated `-dismissed_at, -id`; create via `get_or_create`, 201/200; delete by `<media_type>/<media_id>`; bulk via `bulk_import(limit="dismissed")`). Throttled by the default user throttle like other library writes.
- **Frontend:** the page removes the card from its section state after the POST resolves (and the snapshot follows from state); Undo calls DELETE and re-inserts the item at its saved index. A lazy `useDismissedRecommendations` (provider-free hook used by the Hidden list, with `createInflight` per title key, `guardedReload`, session-generation checks) loads only when the list opens. The card action is a `Button` with `StopOutlined` icon and tooltip "Don't recommend", `aria-label="Don't recommend: <title>"`, on cards rendered without `mutable`. The Hidden list is a collapsed section at the bottom of For You.
- **Backup:** `dismissed.csv` (`media_id`, `media_type`, `title`, `dismissed_at`) through `buildCSVString`; import with `parseBackupCSV` and `parseId`/`parseTitle`/`normalizeWatchedAt`, restored via the bulk endpoint after `muted.csv`. Additive.
- **Clear:** raw delete in `clear_library`, count `dismissed`, `test_clear_library` pin, Danger Zone text and summary (`ProfileModal` part names), hook reload after a clear.

## Risks / Trade-offs

- [Dismiss by mistake] → Undo in the toast and the Hidden list.
- [The gap a dismissal leaves] → the section shows one fewer card until the next refresh; `rotate-rec-sections` fills it from the section's reserve.
- [Order with `watchlist-in-recs`] → this change extends `_serve_sections`; apply after it.
