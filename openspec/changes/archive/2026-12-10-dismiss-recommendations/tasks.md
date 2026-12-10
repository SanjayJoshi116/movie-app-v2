## 1. Backend

- [x] 1.1 `DismissedRecommendation` model (unique per user/title, `(user, -dismissed_at, -id)` index in `Meta.indexes`); migration with the project interpreter; `makemigrations --check` clean
- [x] 1.2 `library_limits` `dismissed: 5,000`; serializers through `MediaIdentityMixin` (title bounds restated)
- [x] 1.3 Views + URLs: list, create (`get_or_create`), delete, bulk (`bulk_import(limit="dismissed")`)
- [x] 1.4 `SeedData.excluded_keys` includes dismissed keys; `_serve_sections` drops dismissed items
- [x] 1.5 `clear_library` raw delete + `dismissed` count; `test_clear_library` pin; `test_list_indexes` entry
- [x] 1.6 Tests: dismiss/undo/idempotent/limit/isolation, excluded in both computes and when served, no refresh scheduled, bulk round trip, clear

## 2. Frontend

- [x] 2.1 API functions + `DismissedRecommendationDTO`; `test_e2e_mock_shapes` sync
- [x] 2.2 `useDismissedRecommendations` (lazy, inflight per title, `guardedReload`, session guards)
- [x] 2.3 Don't recommend on For You/personalized cards (named for the title), remove after success, toast with Undo restoring the card in place
- [x] 2.4 Hidden from For You list (collapsed, lazy, LoadError, empty state, Show again)
- [x] 2.5 Backup `dismissed.csv` export/import through the shared CSV helpers; Danger Zone text and clear summary; reload after clear
- [x] 2.6 Jest: card dismiss + undo + failure, hidden list states, backup round trip and older file, Danger Zone mock gains the new API function

## 3. e2e and docs

- [x] 3.1 TS e2e: dismiss a card and undo (mocks the dismiss endpoints; `paginated([...])` for the list) — CI runs it
- [x] 3.2 CLAUDE.md (library limits list, clear-library collections, backup files, recommendation exclusions), README, ideas.md 140 status
- [x] 3.3 Run typecheck, lint, changed Jest files, changed backend tests, ruff, makemigrations check
