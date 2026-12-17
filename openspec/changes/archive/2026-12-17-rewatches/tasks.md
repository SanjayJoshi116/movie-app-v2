## 1. Data and endpoints

- [x] 1.1 Add `Rewatch` (user, media_id, media_type, watched_at, watched_tz, runtime_minutes with the runtime check, platform; unique user+title+watched_at; indexes user,-watched_at,-id and user,title) and migration `0052_rewatches`; `makemigrations --check` clean
- [x] 1.2 `rewatches: 20,000` in `library_limits.LIMITS`
- [x] 1.3 `GET /api/rewatches/` (paginated, optional mediaId/mediaType), `POST` (title must be watched, zone from `X-Timezone`, no future time, `get_or_create()`), `DELETE <pk>/`, `POST bulk/` (`bulk_import(limit=…)`, skips and counts unwatched titles); serializers restate bounds
- [x] 1.4 Watched removal paths (single, bulk-remove, watched clear) delete the title's rewatches in the same transaction; `clear_library` and account deletion remove them
- [x] 1.5 pytest: watched required, ownership, limits, cascade on every removal path, idempotent restore, zone handling; mock-shape fields

## 2. Stats

- [x] 2.1 `stats_views.stats`: monthly activity, daily heatmap and hours count rewatches (each with its own zone and runtime); `rewatch_count`; titles, genres, scores and platforms per title
- [x] 2.2 `StatsPage`: show the rewatch count when there is one; Hours Watched's left-out count includes rewatches without a runtime
- [x] 2.3 pytest and Jest for the counts

## 3. Frontend

- [x] 3.1 DTOs, `userApi.ts` calls, `useRewatches` on `useLibraryCollection` (lazy, quiet reload, `createInflight`), joined to `collectionsForWrite` and `CrossTabSync`
- [x] 3.2 `MarkWatchedModal` rewatch mode (title, same fields and runtime prefill); "Log a rewatch" on the detail page and the Watched card
- [x] 3.3 "Watched N×" with a viewings list (each day in its own zone, Remove per rewatch) on the detail page and the Watched page
- [x] 3.4 Unmark: with rewatches, a confirm naming how many go with it and no Undo; without, unchanged; waits for the count rather than guessing
- [x] 3.5 Danger Zone text names rewatches
- [x] 3.6 Jest: rewatch mode, counts, viewings list, removal, confirm vs Undo; new dialogs in `dialogsAxe.test.tsx`

## 4. Files

- [x] 4.1 Backup `rewatches.csv` out (`buildCSVString`) and in (after `watched.csv`, `csvParse.ts` helpers, property in `csvProperties.test.ts`); `AccountSnapshot`, `diffBackup`, `pickedContents`; older backups unchanged
- [x] 4.2 Letterboxd export: a `Rewatch` column, one row per rewatch of a movie; its test's cases

## 5. Checks and docs

- [x] 5.1 e2e mocks for `/api/rewatches/**` in `mockAppApi` / `mock_base_django_routes`; an axe run of a detail page with viewings
- [x] 5.2 typecheck, lint, ruff, `makemigrations --check --dry-run`, the changed tests
- [x] 5.3 README, `features.txt`, `CLAUDE.md` (rewatches never change watched status; removal cascades), `ideas.md` 20 to Done on archive
