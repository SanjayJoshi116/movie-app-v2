## Why

Restore is create-only and all or nothing: importing an old backup brings back every title removed since, including the ones removed on purpose, and the dialog shows only per-section totals, so the user can't see what a restore would change before running it (idea 55).

## What Changes

- After a backup file is read, the restore dialog reads the account as it is now and compares, per section (watchlist, watched, ratings, Didn't finish, each list, followed people, episode progress, hidden from notifications, hidden from For You):
  - **In the backup, not in your library**: one row per title (or person, or show), each with a checkbox, all picked by default, with select-all and select-none per section.
  - **Added since**: a count of what the account has that the backup doesn't.
  - **Changed**: titles in both whose rating, review or episode position differ, shown for information. They can't be restored, because a restore never updates an existing row; the dialog says so.
- Import restores only the picked rows. With everything picked (the default) the result is the same as today's restore. A list missing from the account is picked as a whole (its items and, for an empty list, the list itself).
- Poster and score lookups run only for picked rows, so restoring a few titles from a big backup makes a few lookups.
- If reading the account fails, the dialog says so with Retry, and Import stays available for the whole backup, as today.
- Frontend only: the parsers, list matching and bulk endpoints already exist.

## Capabilities

### New Capabilities

### Modified Capabilities
- `data-backup`: adds requirements for comparing a backup with the current library before restoring, and for restoring only the picked rows.

## Impact

- New `src/utils/backupDiff.ts` (pure diff and the picked subset), a read of the account through the existing list endpoints, `src/components/lists/BackupDiffPanel.tsx`, and `CSVImportAllModal.tsx` (shows the panel, imports the picked subset). The list matching in `importLists` moves to a shared helper so the diff and the restore pair lists the same way.
- No backend or backup-format change. Older backups compare the sections they carry.
- Unit tests for the diff and subset; component test for the dialog; e2e restore spec updated for the panel (mocks for the account reads).
