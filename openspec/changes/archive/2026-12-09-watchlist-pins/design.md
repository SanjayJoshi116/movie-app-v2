## Context

`WatchlistEntry` has `added_at` and the index `(user, -added_at, -id)`; `watchlist_detail` already accepts a partial `PATCH` through `WatchlistEntrySerializer` (unused by the frontend). The watchlist bulk endpoint goes through `bulk_import()` (create-only, `limit="watchlist"`). `BulkWatchlistEntrySerializer` is shared with list items. The page filters through `useLibraryFilters` and paginates with `PAGE_SIZES`.

## Goals / Non-Goals

**Goals:** a small pinned set always on top; pins survive backup; limit enforced server-side.

**Non-Goals:** manual ordering inside the band (pin order only; ranking is idea 16); pins on lists; the home strip (idea 197).

## Decisions

- **`pinned_at` timestamp, not a boolean.** It gives the band its order (newest pin first) for free and one nullable column does both. No index: the band is computed client-side from the loaded watchlist, and the server counts pins only on a pin write (`filter(user, pinned_at__isnull=False).count()`), which the existing user index narrows well enough for ≤20,000 rows.
- **Pin via the existing PATCH**: serializer gains `pinned = BooleanField(write_only=True, required=False)` and `pinnedAt` read-only. `update()` maps `pinned` to `now()`/`None`; pinning an already pinned entry keeps its time. The limit check runs inside `transaction.atomic()` under `library_limits.room("watchlist_pins", ...)` with `LIMITS["watchlist_pins"] = (50, "You can pin at most {:,} titles.")`, so two racing pins can't both pass at 49. Save with `update_fields`.
- **Bulk**: a `BulkWatchlistImportEntrySerializer` subclass adds `pinnedAt` (past timestamp) so list items don't accept it. `bulk_watchlist`'s `build` sets `pinned_at`; pin room is computed once under the `watchlist_pins` lock inside the bulk transaction (a new optional `prepare` hook on `bulk_import` or a post-insert `UPDATE` capped by room). Chosen: after the insert, one `UPDATE … SET pinned_at = NULL` for the newest-pinned rows beyond room, counting them as `pinsDropped` in the response. That keeps `bulk_import` generic; the response gains an optional `pinsDropped` count (0 elsewhere is omitted), and the DTO/`BulkImportResult` handle it.
- **Client**: `useWatchlist.setPinned(id, type, pinned)` through `inflight.run(key, …, pinned ? "pin" : "unpin")`, PATCH, then apply the returned `pinnedAt` locally. The page splits the filtered array into `pinned` (sorted by `pinnedAt` desc) and `rest` (sorted, paginated); the page clamp and `?page` logic operate on `rest`.
- **CSV**: export adds `pinned_at`; `parseCSVForImport` and `parseBackupCSV` read it through the same real-moment and 5-minute-future rules as `added_at` (`normalizeWatchedAt`), dropping a bad value per row.

## Risks / Trade-offs

- [`pinsDropped` adds a field to one bulk response] → additive; other bulk endpoints don't send it, and `addBulkResult` treats it as 0.
- [Pagination counts change when a title is pinned (it leaves `rest`)] → the clamp effect already moves to the last non-empty page.

## Migration Plan

One additive migration (`pinned_at` nullable, no default backfill). Declared on the model, generated with `makemigrations` under the project's Django. Rollback: reverse migration drops the column; backups with `pinned_at` still import on older code (unknown column ignored).
