## 1. Backend

- [x] 1.1 `MutedTitle` model (unique per user/title, `(user, -muted_at, -id)` index in `Meta.indexes`); migration via the project interpreter; `makemigrations --check` clean
- [x] 1.2 `library_limits` `muted: 1,000`; serializers through `MediaIdentityMixin` (title bounds restated)
- [x] 1.3 Views + URLs: list (paginated, `-muted_at, -id`), create (`get_or_create`), delete, bulk (`bulk_import(limit="muted")`)
- [x] 1.4 `muted_keys(user, ids)`; exclude in `_window_items` (poll; mark-seen skips them) and `followed_people_recommendations`; also in show-news and calendar followed readers where those changes are applied
- [x] 1.5 `clear_library` raw delete + `muted` count; `test_clear_library` pin; `test_list_indexes` entry
- [x] 1.6 Tests: mute/unmute/idempotent/limit/isolation, excluded from poll + New from + unread count, bulk round trip, clear

## 2. Frontend

- [x] 2.1 API functions + DTO; `test_e2e_mock_shapes` sync
- [x] 2.2 `useMutedTitles` (lazy, inflight per title, `guardedReload`, session guards); `NotificationsProvider` exposes `refresh()`
- [x] 2.3 Not interested on bell items and New from cards (named for the title), success toast with Undo
- [x] 2.4 Following page "Hidden from notifications" section (LoadError, empty state, Unmute)
- [x] 2.5 Backup `muted.csv` export/import through the shared CSV helpers; Danger Zone text; reload after clear
- [x] 2.6 Jest: hook flows, bell mute + undo, Following section states, backup round trip and older file

## 3. e2e and docs

- [x] 3.1 e2e mocks for the muted list where the Following page is used (TS + Python, `paginated([...])`); TS e2e: mute from the bell — CI runs it
- [x] 3.2 CLAUDE.md (library limits list, clear-library collections, backup files), ideas.md 129 status
- [x] 3.3 Run typecheck, lint, changed Jest files, backend pytest + ruff + makemigrations check
