## 1. Backend

- [x] 1.1 Confirm `follow-role-scopes` is applied (`credits_in_scope`, `person:v4` keys)
- [x] 1.2 `followed_people_upcoming` view + URL: query serializer (`from`/`to` dates, span ≤ 31, ordered), cache-only read of `new` lists, scope filter, per-title merge with people names, `uncachedPeople`
- [x] 1.3 Tests: range validation, cache-only (TMDB mock asserts no call), scope applied, merge of two people on one title, uncached count, other users isolated, date bounds inclusive

## 2. Frontend

- [x] 2.1 `fetchFollowedUpcoming(from, to)` in `userApi.ts`; DTO in `src/types/domain.ts`; `test_e2e_mock_shapes` sync
- [x] 2.2 `CalendarPage`: switch (sessionStorage), fetch under the request-id guard, merge before grouping, "Followed" tag, not-loaded note, inline error + retry for the followed part
- [x] 2.3 Jest: off by default makes no call, merge/dedupe, media filter, title filter + export include added titles, partial note, failure keeps popular releases

## 3. e2e and docs

- [x] 3.1 TS e2e: switch on adds a followed title and exports it (mocks the endpoint) — CI runs it
- [x] 3.2 CLAUDE.md (person credits readers list gains the calendar endpoint), ideas.md 133 status
- [x] 3.3 Run typecheck, lint, changed Jest files, backend pytest + ruff
