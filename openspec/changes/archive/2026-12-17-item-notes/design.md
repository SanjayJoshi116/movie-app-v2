## Context

`WatchlistEntry` and `UserListItem` hold only the title's identity, title, poster, score and added time (plus `pinned_at` on the watchlist). `PATCH /api/watchlist/<id>/` already exists (pins). List items have `DELETE` only. Cards come from `LibraryItemCard`; filters from `useLibraryFilters` with `matchesQuery()`. List tools (`listTools.ts`: duplicate, merge, save as list) write through `saveTitlesAsList()` / `bulkAddListItems()`. The backup writes `watchlist.csv` and `lists/*.csv` through `buildCSVString` and reads them with the `csvParse.ts` helpers.

## Goals / Non-Goals

**Goals:**
- One field per entry, edited in place, carried by every path that copies or restores the entry.

**Non-Goals:**
- Notes on watched titles or ratings (a rating's `review` covers those).
- Recording where a title came from automatically: every add button would have to pass it (dropped in the 2026-12-15 review).
- Rich text, links or mentions: the note is plain text rendered as React text.

## Decisions

**`note = CharField(max_length=200, blank=True, default="")` on both models.** Not null, so "no note" has one form. The varchar bound is the limit, so no extra check constraint; the serializers restate `max_length=200` and `allow_blank=True`, and trim surrounding whitespace. Migration `0050_item_notes` adds both columns with the default (no row repair needed).

**Writes.** The watchlist's existing partial `PATCH` gains `note`. `list_items_detail` gains `PATCH` taking only `note` (an `ItemNoteSerializer`), looked up by list and owner as `DELETE` is. The bulk serializers (watchlist and list items) accept an optional `note` for restores and list tools; `bulk_import` creates only, so an existing entry's note is never changed by a restore.

**Card and dialog.** `LibraryItemCard` gains an optional `note` line under the title (one line, ellipsis, `title` attribute and an `aria-describedby` text holding the whole note) and an optional "Edit note" icon button labelled with the title (`Edit note for Dune`). A small `NoteDialog` (antd `Modal` + `Input.TextArea`, `maxLength` 200 with the character count, `autoComplete="off"`) saves through the page's hook; it can't close while saving, and follows the write-feedback pattern (`showSuccess` / `showError(getApiError(…))`). Hooks dedupe with `createInflight()` keyed on the title.

**Filters.** `useLibraryFilters` already takes `getSearchText` (the Ratings page matches reviews); Watchlist and list pages pass a shared `titleAndNote`, which matches title and note separately.

**Copies.** Duplicate and merge pass `keepNotes` to `saveTitlesAsList`, which sends each item's note; the bulk add is create-only, so a title the target already holds keeps its own note. `saveTitlesAsList()` (save a filtered view) carries no note: its sources (Watched, Ratings) have none, and the Watchlist's notes describe watchlist entries, not a list. The undo payload of a watchlist removal includes the note.

**Files.** `watchlist.csv` and `lists/*.csv` gain a trailing `note` column (additive: older readers ignore it, and older files import without it). The Watchlist's and a list's own exports add the column too, with the import side through a `parseNote` helper that drops a too-long value for that row only, plus a property in `csvProperties.test.ts`.

## Risks / Trade-offs

- [The card gets taller] → One line only, ellipsis, and nothing shown without a note; check the grid at 360 px and the `LibraryItemCard` wrapper's `height: "100%"` keeps rows even.
- [Notes are free text in exports] → Same formula guard as titles; the Letterboxd export doesn't carry them (its list format has no per-entry note column the app can rely on).
- [Two pages edit the same kind of field] → One `NoteDialog` and one hook pattern, shared.

## Migration Plan

`0050_item_notes` adds two columns with a default. Rollback: drop the columns; older backups and exports are unaffected, and newer ones import into an older app with the column ignored.
