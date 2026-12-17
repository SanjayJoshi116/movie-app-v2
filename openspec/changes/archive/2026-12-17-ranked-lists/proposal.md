## Why

A list is a set: its items always come back newest-added first, and the page can only re-sort them by date, title or score. "My top 10 Kannada films" or "the order to watch the Marvel films in" can't be kept, and nothing in the app moves a title up or down (idea 16, P3).

## What Changes

- A list can be switched to **Ranked**. Switching it on keeps the order on screen as the ranking; switching it off returns the list to newest-added first, and switching back restores the ranking.
- In a ranked list each card shows its rank, and offers Move up, Move down and "Move to position…", from buttons that work by keyboard and on a phone. Drag and drop is left for later.
- A ranked list opens sorted by rank. Moving is offered only when the list is shown by rank with no filter, so a move never surprises.
- A title added to a ranked list goes to the bottom; removing one closes the gap.
- Duplicating a ranked list keeps the ranking; merging into a ranked list adds the source's titles at the bottom in the source's order.
- The ranking travels in the backup and in the list's CSV export, with their imports.
- `PATCH /api/lists/<id>/` takes `ranked`; `POST /api/lists/<list>/items/<item>/move/` moves an item. Adds a migration.

## Capabilities

### New Capabilities
<!-- none -->

### Modified Capabilities
- `user-lists`: list items keep their newest-first order unless the list is ranked; ranked lists, their controls and how list tools treat them.
- `data-backup`: list files carry the rank and each list's ranked flag.

## Impact

- Backend: `UserList.ranked` and `UserListItem.position` (migration `0051`), `UserListSerializer.get_items` ordering, `lists_detail` PATCH, a move endpoint with renumbering under a row lock, item create and bulk add appending at the bottom, item removal closing the gap.
- Frontend: `ListDetailPage` (Rank sort, rank badges, move controls, Ranked switch), `LibraryItemCard` or a rank wrapper, a "Move to position" dialog, `listTools.ts` (duplicate, merge), `backup.ts` (manifest `ranked`, `position` column), the list CSV export and import, the lists hook's writes.
- Tests: pytest for ordering, moving, renumbering and concurrency; Jest for the controls and list tools; e2e for keyboard moving.
