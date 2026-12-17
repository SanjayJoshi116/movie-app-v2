## Context

`UserListItem` has no order field. `UserListSerializer.get_items` sorts in Python by `(added_at, id)` descending to reuse the list view's prefetch. `ListDetailPage` re-sorts on the client through `useLibraryFilters` (`added-desc`, `added-asc`, `title-asc`, `rating-desc`) and exports a CSV. List tools (`listTools.ts`) duplicate and merge through `bulkAddListItems()`; the backup writes one CSV per list plus a manifest entry (`name`, `description`, `createdAt`). Nothing in the app reorders anything today.

## Goals / Non-Goals

**Goals:**
- A stored, gapless rank per item of a ranked list, changed one move at a time, safe under concurrent moves.
- Keyboard- and touch-first controls; every path that copies or restores a list keeps the ranking.

**Non-Goals:**
- Drag and drop (later, on top of the same move endpoint).
- Tier layouts (S/A/B/C; dropped in review).
- Ranking the watchlist (pins cover "these first").

## Decisions

**`UserList.ranked` (bool, default false) and `UserListItem.position` (int, null).** `position` is kept when a list is switched off, so switching it on again restores the ranking. A `CheckConstraint` keeps `position` ≥ 1 when set. No unique constraint on `(user_list, position)`: renumbering with `bulk_update` would collide mid-statement, and Postgres's deferrable unique constraint would be the only fix. Gaplessness is kept by doing every change under a row lock instead, and a test pins it. Migration `0051_ranked_lists`, no data repair (all lists start unranked).

**Switching on.** `PATCH /api/lists/<id>/ {ranked: true}` locks the list (`select_for_update`) and numbers the items: those that already have a position first, in position order, then the rest newest-added first. A list ranked for the first time therefore takes the order it was shown in. Switching off only clears the flag.

**One move endpoint.** `POST /api/lists/<list>/items/<item>/move/ {position}`, `position` from 1 to N (clamped server-side to N). Under the list's row lock: read the items in rank order, move one, write positions 1..N with `bulk_update`. Move up and Move down are moves to rank ± 1 from the client. *Alternative:* `PUT` the whole order: up to 2,000 ids per press, and a stale tab would overwrite a newer order silently; a single move from a stale tab still does what the user saw ("this one to 3").

**Adds and removals keep the sequence.** In a ranked list, single and bulk adds take the list lock and append after the highest position, in request order. Single removals, bulk-remove and clear-items renumber the rest in the same transaction. In an unranked list, adds leave `position` null, and they're appended when the list is next ranked.

**Order on read.** `get_items` sorts ranked lists by `(position or ∞, -added_at, -id)`, so a list is never wrong even if a null slipped in. Unranked lists sort as today.

**Page.** `ListDetailPage` gets a Ranked switch, a `rank` sort that is the default for a ranked list (the sort restore is keyed per list, so one list's choice doesn't leak into another), a rank badge on each card, and three icon buttons ("Move Alien up", "Move Alien down", "Move Alien to position…") shown only when the sort is `rank` and no filter is on. Otherwise a one-line note says why they're missing. "Move to position" opens a small dialog with an `InputNumber` from 1 to N. After a move, focus stays on the same title's button at its new place. Moves go through the lists hook with `createInflight()` keyed on the list (one move at a time per list) and a quiet reload.

**Tools and files.** Duplicate creates the copy, adds items in rank order and sets `ranked`. Merge into a ranked target appends missing titles in the source's shown order, which the append rule already does. The backup manifest gains `ranked` per list, and each list CSV a `position` column (empty when unranked). A restore creates the list, adds items in position order, then sets `ranked`. The list's own CSV export adds `position` for a ranked list. Its import, when every row has a valid position, adds in that order and ranks the new list. Older files work as before.

**As built.** These details differ from the plan above:
- Titles sent to a ranked list in several requests stop at the first that fails (`inOrder`), and the rest count as failed: later ones would take the missing ones' ranks, and a second run couldn't repair that.
- Renumbering is one set-based `UPDATE … FROM unnest(…)` instead of `bulk_update`, which spent most of a second building a 2,000-branch CASE while the list was locked. An add asks the database for the last rank and renumbers only when an item has none.
- `POST /api/lists/` also takes `ranked`. Duplicate and the restore create the list ranked first, then add in rank order: switching it on afterwards would rank the items by their kept dates instead.
- The move and the `PATCH` answer the whole list, which replaces the client's copy, so no separate quiet reload is needed.
- Only ranked lists are locked by adds and removals. An add racing the switch-on can land without a rank; it is shown last and numbered by the next change.
- The per-list sort restore stores only a sort the user picked, so a list's default can change with its Ranked switch.

## Risks / Trade-offs

- [Lock contention] → One list row per move, held for one read and one `bulk_update` of at most 2,000 rows; moves are human-paced.
- [Stale tab moves] → A move applies to the server's current order; cross-tab sync reloads the other tab right after, so it shows the truth.
- [Sort restore confusion] → Per-list sort keys and the rank default; the move buttons' absence is explained, never silent.

## Migration Plan

`0051_ranked_lists` adds a boolean with a default and a nullable integer with its check constraint. Rollback drops both: lists go back to newest-first, which is what an older backup or app reads anyway.
