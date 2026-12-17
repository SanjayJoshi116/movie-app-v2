## Why

A watchlist or list entry says nothing about why it's there: "watch with dad", "the director's cut", "Priya recommended it" are lost the moment the title is added. A rating's review covers watched titles, but nothing covers what is still to watch (idea 6, P3).

## What Changes

- Each watchlist entry and each list item can carry one optional note, up to 200 characters.
- The note shows on the title's card on the Watchlist and on the list's page, and can be added, changed or removed there from an icon button naming the title.
- The Watchlist and list text filters match the note as well as the title.
- Notes travel with the title where the app copies it: duplicating a list, merging lists (the target's own note wins), the backup and its restore, and the Watchlist and list CSV exports with their imports.
- Marking a watchlist title watched leaves its note on the watchlist entry; removing the entry removes its note, with Undo bringing both back.
- `PATCH /api/watchlist/<id>/` takes `note`; list items gain `PATCH /api/lists/<list>/items/<item>/`. Adds a migration.

## Capabilities

### New Capabilities
- `item-notes`: notes on watchlist entries and list items: limits, where they show, editing, filtering, and how they're copied.

### Modified Capabilities
- `data-backup`: the watchlist and list files gain a `note` column, restored only onto entries the restore creates.

## Impact

- Backend: `note` on `WatchlistEntry` and `UserListItem` (migration `0050`), their serializers and bulk serializers, a `PATCH` on `list_items_detail`, list duplicate/merge paths if they copy on the server.
- Frontend: `LibraryItemCard` (note line and edit button), a small `NoteDialog`, `WatchlistPage`, `ListDetailPage`, the library hooks' writes, `useLibraryFilters` text match, `listTools.ts` (duplicate, merge), `backup.ts`, `export.ts`, `csvParse.ts` and `listImport.ts`, the undo payload in `useUndoableRemoval` for watchlist removals.
- Tests: pytest for the field limits, PATCH ownership and bulk restore; Jest for the card, dialog, filter, list tools and CSV round trip.
