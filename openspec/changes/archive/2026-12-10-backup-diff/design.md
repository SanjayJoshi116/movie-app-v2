## Context

`CSVImportAllModal` reads a ZIP into `BackupContents` (`readBackupZip`), shows per-section `Tag` counts, then `handleSubmit` runs `enrichPosterPaths` over every row and one bulk write per section (`bulkImport`, `bulkAddListItems` via `importLists`, `bulkImportFollowed`, `bulkImportEpisodeProgress`, `bulkImportMuted`, `bulkImportDismissed`), all under a `sessionGuard()`. `importLists` already does a fresh `fetchAllPages("/lists/")` and pairs backup lists with existing ones by name, then creation time, oldest unmatched first. Library contexts can be stale or not loaded (followed people and muted titles load lazily), so the comparison can't rely on them.

## Goals / Non-Goals

**Goals:** see what a restore would add; restore a subset; no backend change; default behaviour equals today's.

**Non-Goals:** restoring changed values (would need update semantics and conflict rules, the reason idea 56 was dropped); comparing list names/descriptions or watched dates; diffing two backup files against each other.

## Decisions

- **Fresh account read, not contexts.** `readAccountSnapshot()` fetches with `fetchAllPages` at `LIBRARY_PAGE_SIZE`: watchlist, watched, ratings, abandoned, lists (nested items), followed people, episode progress, muted, dismissed. Run in parallel, under the session generation check (drop the result unless `isCurrentSession(gen)`), through `useLatestOnly()` so a new file pick or Retry discards an older read. One failed endpoint fails the comparison (a partial diff would show present titles as missing).
- **Pure diff.** `diffBackup(contents, snapshot)` in `src/utils/backupDiff.ts` returns, per section, `{ missing: Row[], addedSinceCount, changed: {row, backupValue, accountValue}[] }`. Keys: `titleKey()` for media rows, `person:<id>`, `show:<id>`. Changed: ratings (`userRating` or `review`), episode progress (season/episode). Duplicate keys inside a backup section collapse to the first (the bulk endpoint would skip the rest anyway).
- **Shared list pairing.** Extract `pairBackupLists(backupLists, existing)` from `importLists` (name, then creation time, each existing list used once). The diff compares each backup list's items with its paired list's items; an unpaired list is wholly missing. `importLists` uses the same helper for a whole-backup restore. A picked restore uses the comparison's pairing (`diff.listPairing`), checked against a fresh read only for lists deleted since (created again), so titles land in the lists the panel showed even if another tab added a same-name list meanwhile.
- **Picked subset, existing import path.** Picks are a `Set<string>` of row ids per section (list rows keyed by backup list index + title key), initialised to every missing row. `pickedContents(contents, diff, picks)` returns a `BackupContents` with only picked rows (an unpaired list kept when its list-level pick is on, with its picked items; a paired list with no picked items dropped). `handleSubmit` runs unchanged on that subset, so ordering, timestamps, `orderForImport`, poster lookups and the report stay one implementation. Unpicked rows that already exist would be skipped anyway; dropping them also saves their lookups and requests.
- **Fallback.** No snapshot (loading or failed) → Import acts on the full `contents`, today's behaviour; the panel shows a spinner or an `Alert` with Retry. Import is disabled while the comparison loads (a few requests) and enabled again on failure.
- **UI.** `BackupDiffPanel`: antd `Collapse`, one panel per section with a header "Watchlist: 3 missing · 5 added since · 1 changed" and an "All / None" pair; inside, a paginated list (20 per page) of checkbox rows (poster thumb `POSTER_THUMB_URL` or `PosterPlaceholder`, `mediaLabel(title, id)`, year if known) and a "Changed" sublist without checkboxes ("In backup: 6 · Now: 9"). Checkbox labels name the title. Phone width: single column, no fixed widths. Load the frontend-design skill before building it; repo rules (tokens, `FONT_SIZE`, no color literals) win.
- **Dialog width.** The modal gets `width: "100%", maxWidth: 720` while a comparison is shown (today's default width is too narrow for rows).

## Risks / Trade-offs

- [20,000-row sections] → rows are paginated, sets hold keys only; diff is O(n) with maps.
- [Account changes between comparison and import] → the restore is still create-only, so a title added meanwhile is skipped, not duplicated; the report counts it as skipped.
- [Extra reads on every restore] → about nine paginated GETs, mostly one page each; the restore already reads `/lists/`.

## Migration Plan

Frontend only, no format change. Rollback: revert the components.
