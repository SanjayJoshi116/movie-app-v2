## 1. Backend

- [x] 1.1 Add `note` (CharField 200, blank, default "") to `WatchlistEntry` and `UserListItem`; migration `0050_item_notes`; `makemigrations --check` clean
- [x] 1.2 Serializers: `note` on the watchlist and list item serializers and both bulk serializers (`max_length=200`, `allow_blank`, trimmed); a 201-character note answers 400
- [x] 1.3 `PATCH /api/lists/<list>/items/<item>/` taking only `note`, owner-checked like `DELETE`
- [x] 1.4 Restores create only: a bulk import never changes an existing entry's note
- [x] 1.5 pytest: limits, blank, other users' entries unreachable (404), bulk restore sets notes only on new rows; mock-shape test fields

## 2. Frontend cards and editing

- [x] 2.1 DTOs and `userApi.ts` calls for the note writes; library hooks gain `setNote` with `createInflight()` and the quiet reload
- [x] 2.2 `LibraryItemCard`: optional note line (one line, ellipsis, full note for screen readers) and an "Edit note for <title>" icon button; check the 360 px grid and the wrapper's `height: "100%"`
- [x] 2.3 `NoteDialog`: textarea with 200-character count, can't close while saving, write-feedback pattern; added to `dialogsAxe.test.tsx`
- [x] 2.4 Wire it on `WatchlistPage` and `ListDetailPage`
- [x] 2.5 `useLibraryFilters`: optional `getSearchText`; Watchlist and list pages match title and note

## 3. Copies

- [x] 3.1 `listTools.ts`: `keepNotes` for Duplicate and Merge (a title the target already holds keeps its own note); Save as list copies none
- [x] 3.2 Watchlist removal Undo restores the note
- [x] 3.3 Jest: card, dialog (success, failure, too long), filter by note, duplicate, merge, undo

## 4. Files

- [x] 4.1 Backup `watchlist.csv` and `lists/*.csv`: trailing `note` column out and in; older files import unchanged
- [x] 4.2 Watchlist and list CSV exports add `note` through `buildCSVString`; imports read it with a `parseNote` helper that drops an over-long value for that row only; property in `csvProperties.test.ts`

## 5. Checks and docs

- [x] 5.1 e2e mocks carry `note`; a Watchlist axe run with a noted title
- [x] 5.2 typecheck, lint, ruff, `makemigrations --check --dry-run`, the changed tests
- [x] 5.3 README, `features.txt`, `ideas.md` 6 to Done on archive
