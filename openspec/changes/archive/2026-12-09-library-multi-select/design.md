## Context

Per-item writes go through each hook's `createInflight()` slot; clears go through `runExclusive()`. `watched_clear` uses `_raw_delete` plus one `schedule_refresh` because `WatchedEntry.delete()` fires `post_delete` (one refresh trigger per row). `LibraryItemCard` is a poster link plus action buttons. Mark-watched writes from one title go through `MarkWatchedModal`, which prefills runtime with `prefillRuntime()` from the appended details request. Import lookups go through `pacedLookup` (under the per-user `tmdb_proxy` rate, waits out a 429).

## Goals / Non-Goals

**Goals:** select, then remove / add to list / mark watched, with one refresh and one request per 500 titles; real runtimes for bulk-marked titles.

**Non-Goals:** selection across pages (the selection is the current page plus what the user checks; pagination clears it); bulk rate; bulk actions on Lists overview, Following or the rate page; per-title platform in the bulk dialog.

## Decisions

- **Endpoint shape**: `POST /<collection>/bulk-remove/` with `{"items": [{"mediaId", "mediaType"}]}` (≤500), validated by a `BulkRemoveSerializer` (`MediaIdentityMixin` child, `max_length=500`), answered `{removed}`. POST, not DELETE with a body (proxies and some clients drop DELETE bodies). The delete is one statement built from an `OR` of `(media_id, media_type)` pairs scoped to the user (or `user_list` for list items, after `get_object_or_404` on the list). Watched uses `_raw_delete` + one `schedule_refresh` when anything was removed, mirroring `watched_clear` and its pin that nothing references `WatchedEntry`; watchlist and list items have no delete signals, so a plain `.delete()` is fine.
- **Client ordering**: `removeMany(keys)` in each hook runs under `inflight.runExclusive()` (lists: `inflight.group(listId).runExclusive()`), chunks by 500, applies each chunk's removal locally after it settles, and reports `{removed, failed}`. A failed chunk stops nothing else and leaves its titles shown.
- **Selection state** lives in a `useSelection(visibleKeys)` hook (keys from `titleKey`): `toggle(key, { shift })`, `selectAll()`, `clear()`, `anchor` for ranges. It clears when `visibleKeys` identity changes (filters, sort, page), which is the simplest correct rule.
- **Card**: `LibraryItemCard` gains optional `selectable`, `selected`, `onSelect(shiftKey)` props, rendering an antd `Checkbox` in the card body (outside the poster link, since a control can't be nested in a link) and hiding `actionButtons` while selectable. Checkbox `aria-label` "Select <mediaLabel>".
- **Bulk mark watched**: `BulkMarkWatchedDialog` runs `pacedLookup` over the selection with `fetchMovieDetails`/`fetchTVDetails` (the same appended requests detail pages make, so often a shared/cached hit) and `prefillRuntime()`, then one `bulkImport("watched", entries, { guard })` with `watchedTz` = the device zone and `watchedAt` = now. Server-side the bulk endpoint already skips existing watched titles and schedules one refresh. Then `reload()` the watched hook. Alternative: send runtime null and let a backfill fill it — rejected, because nothing backfills runtime and Stats' hours would silently undercount. Selection limit: none; progress shows `n / total`.
- **Add to list** reuses list-tools' `saveTitlesAsList` when that change has landed; otherwise this change adds the helper and list-tools reuses it (whichever ships first owns it).

## Risks / Trade-offs

- [Bulk mark of 200 titles takes ~2 minutes at the paced rate] → progress and a held dialog; the user can pick fewer. Cached details make repeats fast.
- [A bulk remove removes titles the user didn't see because another tab added a duplicate key] → keys are `(id, type)`, unique per collection; the remove affects exactly the named titles.
- [Shift-click semantics on touch] → touch has no shift; "Select all on this page" covers the bulk case.
