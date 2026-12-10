## 1. Logic

- [x] 1.1 `src/utils/backupDiff.ts`: `readAccountSnapshot()` (parallel `fetchAllPages`, every section the backup restores), `diffBackup(contents, snapshot)` (missing, added-since count, changed ratings and episode progress), `pickedContents(contents, diff, picks)`
- [x] 1.2 Extract `pairBackupLists()` from `CSVImportAllModal.importLists`; both the diff and the restore use it
- [x] 1.3 Unit tests: missing / added-since / changed per section, duplicate keys, older backups without newer sections, list pairing (shared names, creation times, unpaired and empty lists), subset with all picked equals the full contents

## 2. UI

- [x] 2.1 Load the frontend-design skill; `BackupDiffPanel.tsx` (Collapse per section, All/None, paginated checkbox rows naming the title, Changed sublist without checkboxes, not-restorable note)
- [x] 2.2 `CSVImportAllModal`: read the snapshot after a parse (`useLatestOnly`, session check), loading state, failure `Alert` with Retry, Import sends `pickedContents` (full contents when no snapshot), `maxWidth: 720`
- [x] 2.3 Component test: picks change what `bulkImport` receives; failed read → Retry and full restore; nothing picked in a section → no request for it
- [x] 2.4 e2e: update the restore spec with mocks for the account reads; one test unpicks a row and asserts the bulk body

## 3. Docs

- [x] 3.1 README backup section, CLAUDE.md "Imports, backups" bullet (restore goes through the diff; `pairBackupLists` is the one pairing rule), ideas.md 55 status
- [x] 3.2 `npm run typecheck`, `npm run lint`, changed Jest tests
