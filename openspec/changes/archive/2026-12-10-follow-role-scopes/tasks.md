## 1. Backend: roles in cached credits

- [x] 1.1 `_clean_credit` keeps `acting`/`character` (cast) and `jobs` (crew, `[department, job]`), with the length caps; `_fetch_person_credits` merges roles into the one entry per `(id, media_type)` (jobs capped at 6)
- [x] 1.2 Key prefix `person:v4:` for both keys; update docstrings and CLAUDE.md's cache-key note
- [x] 1.3 `credits_in_scope(credits, scope)` and `role_label(credit, scope)` helpers; `credit_item` callers add `role`
- [x] 1.4 Tests: merge of cast+crew roles, caps, label rules (acting first, two max), Creator counted as directing_writing, old v3 entries ignored

## 2. Backend: scope field and API

- [x] 2.1 `FollowedPerson.scope` with choices/default; migration via the project interpreter; `makemigrations --check` clean
- [x] 2.2 `_follow_data` returns `scope`; `followed_people_detail` gains `PATCH` (input serializer with choices, `update_fields`, 404 when not followed); follow `POST` and `BulkFollowedPersonSerializer` accept optional `scope`
- [x] 2.3 `_window_items` filters each person's credits by scope (poll and mark-seen); `followed_people_recommendations` likewise
- [x] 2.4 Tests: PATCH ok/400/404/other user, scope filters poll + mark-seen + New from, title brought by a second follow, bulk round trip with scope; `test_tmdb_live` shape check for `character`, `job`, `department` and a known creator's credit

## 3. Frontend

- [x] 3.1 Types: `FollowedPersonDTO.scope`, `NewReleaseNotification.role`, recommendation item `role`; `test_e2e_mock_shapes` DTO sync
- [x] 3.2 `FollowedPeopleContext.setScope` via the inflight slot, session-guarded, bumps `changes`
- [x] 3.3 Scope picker on `FollowingPage` cards and on `PersonPage` beside Follow (disabled while loading/error, like Follow)
- [x] 3.4 `NotificationBell` and the "New from" cards show the role
- [x] 3.5 Backup: `followed.csv` `scope` column; `parseFollowScope` in `csvParse.ts`; bulk payload carries it
- [x] 3.6 Jest: setScope success/failure, picker states, bell role text, backup round trip and older file

## 4. e2e, checks and docs

- [x] 4.1 e2e mocks (TS + Python): followed-people records `scope: "all"`, notification items `role`
- [x] 4.2 TS e2e: change a scope on the Following page (CI runs it)
- [x] 4.3 CLAUDE.md (person credits bullet: roles, v4, scope), ideas.md 128 status
- [x] 4.4 Run typecheck, lint, changed Jest files, backend pytest + ruff + makemigrations check, live TMDB checks
