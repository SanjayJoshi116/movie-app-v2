## 1. Backend model and endpoints

- [x] 1.1 `AbandonedEntry` model (unique_together, `(user, -abandoned_at, -id)` index in Meta), migration generated with the project interpreter, `makemigrations --check` clean, `test_list_indexes` entry
- [x] 1.2 Serializers (single with MediaIdentityMixin + bounds, bulk with `abandonedAt` past timestamp) and `LIMITS["abandoned"]`
- [x] 1.3 `abandoned_views.py`: list (paginated, `-abandoned_at, -id`), create via `library_limits.get_or_create` refusing watched titles, delete, bulk (skips watched keys, limit), URLs
- [x] 1.4 Watched single add and bulk remove shelf rows for added titles in their transaction
- [x] 1.5 `clear_library` raw delete + `test_clear_library` pin; signals/`after_create` schedule refreshes
- [x] 1.6 Tests: CRUD, limit, watched refusal, mutual exclusion both ways, bulk counts, clear, isolation, refresh scheduling

## 2. Recommendations

- [x] 2.1 `_seeds` drops abandoned keys; `SeedData.excluded_keys` (watched ∪ rated ∪ abandoned) used by every compute's candidate filter
- [x] 2.2 Tests: rated-8 shelf title seeds nothing; shelf title never in any section

## 3. Frontend

- [x] 3.1 Types/DTO, `userApi` bulk kind, `useAbandoned` hook (inflight, guardedReload, session checks, hasLoaded) and provider in `index.tsx`
- [x] 3.2 Watched add path drops the title from the shelf locally; imports reload the shelf
- [x] 3.3 `DidNotFinishPage` (route `/watched/didnt-finish`, page title, FilterBar/useLibraryFilters/MediaGrid/LibraryItemCard, load states, remove); link with count on WatchedPage
- [x] 3.4 Detail pages: "Didn't finish" / "Remove from Didn't finish" with the watchlist option, hidden when watched
- [x] 3.5 Backup `didnt_finish.csv` export + restore after watched, `csvParse` row helpers; clear-library reload list and Danger Zone text

## 4. Tests and docs

- [x] 4.1 Add the shelf load to `mockAuthedBase`/`mockAppApi` and `mock_base_django_routes` (`paginated([])`); DTO in `test_e2e_mock_shapes`
- [x] 4.2 Jest: hook, page states, detail action, backup round trip
- [x] 4.3 TS e2e: abandon from a detail page, see it on the shelf, mark watched moves it
- [x] 4.4 CLAUDE.md: collection lists (limits, clear, backup, Danger Zone) and the "one watched flag" note mention the shelf; ideas.md 47 status
- [x] 4.5 Run typecheck, lint, Jest (changed test files), backend pytest + ruff + makemigrations check
- [x] 4.6 Touched e2e specs: run by CI, not locally
