## Why

For You decides "nothing to recommend from" on the frontend: it counts watched titles plus ratings above 4 (`isLiked`, `src/constants/taste.ts`), restating the backend's `_seeds` rule and `LIKED_ABOVE`, and it has to wait for the ratings load and carry its own error branch to do so (ideas.md 243, BUG_BACKLOG item 67). Two copies of one rule drift; the Didn't finish shelf already made them differ (a shelved title rated above 4 seeds nothing on the server but still counts on the page).

## What Changes

- Both recommendation endpoints (`for-you`, `personalized`) answer `seedCount`: how many titles the user's recommendations are built from, by the server's own seed rule (watched titles, plus titles rated above 4 that aren't watched, minus Didn't finish titles).
- With `seedCount` 0 the endpoints answer `status: "ready"` with no sections and start no refresh: there is nothing to compute from, and a row stored before a library clear is not served.
- For You renders its empty state and its "based on N titles" line from `seedCount`, and no longer reads the ratings context for that decision. The ratings-failed branch that existed only for it goes.
- The welcome page keeps its local `isLiked` check: it decides from the ratings made on that page, before any recommendation exists.

## Capabilities

### New Capabilities

### Modified Capabilities
- `taste-seed`: For You's empty state is decided from the server's seed count, not a frontend restatement of the rule.
- `recommendation-refresh`: an account with no seeds gets an empty, ready answer and no refresh.

## Impact

- Backend: `recommendations.py` `seed_count(user)` (DB counts matching `_seeds` minus shelf titles), `_recommendations_response` adds `seedCount` and the no-seed short-circuit; tests in `test_rated_seeds.py` / `test_recommendations_api.py`.
- Frontend: `RecommendationsResponse.seedCount` (`userApi.ts`), `RecommendationsPage.tsx` (drops `useRatingsContext`/`isLiked`, the saved snapshot carries the count), Jest tests; e2e mocks of the two endpoints add `seedCount` (TS + Python), `test_e2e_mock_shapes` if it covers the response.
- No model change, no new TMDB call.
