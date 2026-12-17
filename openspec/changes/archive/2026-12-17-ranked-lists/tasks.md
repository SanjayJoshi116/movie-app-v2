## 1. Backend

- [x] 1.1 Add `UserList.ranked` (default false) and `UserListItem.position` (nullable, `CheckConstraint` ≥ 1); migration `0051_ranked_lists`; `makemigrations --check` clean
- [x] 1.2 `get_items`: ranked lists by `(position or ∞, -added_at, -id)`, unranked unchanged; serializers expose `ranked` and `position` (read-only)
- [x] 1.3 `PATCH /api/lists/<id>/` takes `ranked`; switching on numbers items under the list's row lock (positioned first, the rest newest-first)
- [x] 1.4 `POST /api/lists/<list>/items/<item>/move/ {position}`: serializer-bounded, clamped to N, owner-checked, renumbers 1..N under the row lock
- [x] 1.5 Single and bulk adds to a ranked list append after the last rank in request order; single, bulk and clear removals renumber in the same transaction
- [x] 1.6 pytest: ordering, switch on/off/on, moves (up, down, to 1, past N), adds, removals, gapless after concurrent moves (two threads), ownership; mock-shape fields

## 2. Frontend

- [x] 2.1 DTOs and `userApi.ts`: `ranked`, `position`, the move call; lists hook `setRanked` and `move` with `createInflight()` per list and a quiet reload
- [x] 2.2 `ListDetailPage`: Ranked switch; `rank` sort, default for ranked lists, sort restore keyed per list; rank badge on cards
- [x] 2.3 Move up, Move down and "Move to position…" icon buttons naming the title, only with rank sort and no filter, else a one-line note; focus stays on the moved title; the position dialog (`InputNumber` 1..N, can't close while saving) joins `dialogsAxe.test.tsx`
- [x] 2.4 `listTools.ts`: duplicate keeps rank order and sets `ranked`; merge into a ranked list appends in the source's order
- [x] 2.5 Jest: switch, sort default, buttons' availability, move success and failure, dialog bounds, duplicate and merge

## 3. Files

- [x] 3.1 Backup: manifest `ranked` per list, `position` column per list CSV; restore adds in position order then ranks; older backups unchanged
- [x] 3.2 List CSV export adds `position` for ranked lists; import ranks a new list when every row has a valid position (`csvParse.ts` helper, property in `csvProperties.test.ts`)

## 4. Checks and docs

- [x] 4.1 e2e: rank a mocked list and move a title by keyboard; the list page in `e2e/axe.spec.ts` with a ranked list
- [x] 4.2 typecheck, lint, ruff, `makemigrations --check --dry-run`, the changed tests
- [x] 4.3 README, `features.txt`, `ideas.md` 16 to Done on archive
