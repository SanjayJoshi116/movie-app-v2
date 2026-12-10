## 1. Backend

- [x] 1.1 `seed_count(user)` in `recommendations.py` (DB counts: watched + liked unwatched ratings not on the shelf, `LIKED_ABOVE`)
- [x] 1.2 `_recommendations_response`: `seedCount` on every answer; at 0 answer ready/empty without reading the row or starting a refresh
- [x] 1.3 Tests: `seed_count` equals `len(SeedData(...).seeds)` on mixed fixtures; new account and post-clear answers empty with no refresh started; `seedCount` present on ready/pending/unavailable answers

## 2. Frontend

- [x] 2.1 `RecommendationsResponse.seedCount` in `userApi.ts`
- [x] 2.2 `RecommendationsPage`: seed count from the answer (saved in the session snapshot; missing means unknown), empty state and "based on N titles" from it; drop `useRatingsContext`, `isLiked`, the ratings-failed branch and the local seed gate
- [x] 2.3 Jest: empty state from `seedCount: 0`, recommendations shown with ratings failing, no empty state before the answer, old snapshot without the field

## 3. e2e and docs

- [x] 3.1 Add `seedCount` to the two endpoints' e2e mocks (TS + Python); `test_e2e_mock_shapes` if it reads them
- [x] 3.2 CLAUDE.md (the "nothing to recommend from" sentence in recommendation refresh triggers), ideas.md 243 status, BUG_BACKLOG item 67 status
- [x] 3.3 Run typecheck, lint, changed Jest files, changed backend tests, ruff
