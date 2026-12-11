## 1. Backend model and API

- [x] 1.1 `FollowedCompany` model (constraints, index in `Meta`) + `makemigrations`; `library_limits` entry (200)
- [x] 1.2 Serializers (`companyId`, `name`, `logoPath` bounds; bulk serializer) and `company_views.py`: list/create/delete/bulk; URLs; DTO in `src/types/domain.ts` (shape test reads it)
- [x] 1.3 (tests written in `test_followed_companies.py`, `test_clear_library` pin updated; not run yet) `clear_library` deletes them; `test_clear_library` pin; tests for limits, idempotent follow, delete, bulk

## 2. Studio news

- [x] 2.1 `company_news` cache alias in `settings.py` (LocMem with its own `LOCATION` under DEBUG, `DatabaseCache` table `company_news_cache` otherwise); conftest clears it and the late results
- [x] 2.2 `company_news.py`: fetch (two discover calls, date window), clean, cache 6 h, failures not cached, late results kept, `COMPANY_NEWS_MAX_FETCH` 10
- [x] 2.3 (items carry `studioName`, `personName` "") Poll: studios after persons and shows under the same deadline; items labelled with the studio; dedupe against person items; watched/muted filters; mark-seen from cache only
- [x] 2.4 (written in `test_followed_companies.py`; ruff and `makemigrations --check` pass; passed 2026-12-11) Tests: budget shared (slow studio fetch can't extend the answer), cap per poll, failure not cached, late result used next poll, dedupe, seen rules; `ruff`, `makemigrations --check`
- [x] 2.5 (check added: `test_studio_news_discover`; passed 2026-12-11) Live TMDB check: discover movie/tv with `with_companies` and the date window; run `RUN_LIVE_TMDB=1 pytest -m live_tmdb`

## 3. Frontend

- [x] 3.1 `userApi` functions; `FollowedCompaniesProvider` (lazy, guarded reload, session checks, inflight, `quietReload`) mounted in `index.tsx`
- [x] 3.2 Company page Follow/Following button (disabled while loading or failed)
- [x] 3.3 Following page Studios section (load states, Unfollow, links); notification items "From <studio>"
- [x] 3.4 Cross-tab: `collectionsForWrite` table + `CrossTabSync` map; clear-library reload
- [x] 3.5 Backup: `followed_studios.csv` export, parse helpers, `AccountSnapshot`/`diffBackup`/`pickedContents`, restore after `followed.csv`; Danger Zone text

## 4. Tests and docs

- [x] 4.1 (written: `FollowedCompaniesContext.test.tsx` (provider, button, section), `followedStudiosBackup.test.ts`, `companyLabel.test.ts`, `crossTabSync.test.ts` cases; passed 2026-12-11) Jest: provider rules, button states, Following section, backup round trip and older backup, cross-tab mapping
- [x] 4.2 (written: `e2e/follow-studios.spec.ts`; both base mocks answer `followed-companies/`; passed 2026-12-11) E2E (TS + Python base mocks where the Following page loads studios): follow from a company page, unfollow from Following, bell item label
- [x] 4.3 (typecheck, lint, ruff, `manage.py check` pass; passed 2026-12-11) `npm run typecheck`, `npm run lint`, changed Jest files, backend tests for touched modules
- [x] 4.4 README, CLAUDE.md (studio follows beside followed people: alias, poll order, backup file, clear), `docs/ARCHITECTURE.md` (why a separate model)
