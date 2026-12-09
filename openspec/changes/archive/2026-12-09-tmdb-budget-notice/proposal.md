## Why

Background TMDB title fetches (the watched-title metadata backfill and the recommendations' title-details fill) share a budget of 1,000 per user per UTC day (`tmdb_budget`), and running out is silent by design: it's not a failure. After a big import (a 20,000-title library takes 20 days to fill), Stats shows thin genre, language and decade charts, and For You is built from part of the library, with nothing saying why or that it will fill in. Idea 112 (B2, P2). It matters more now that a TMDB library import (0.35.0) and rated-only seeds (0.36.0) bring large libraries in at once.

## What Changes

- Stats answers how many watched titles still wait for their details (genres, language, year), and whether today's TMDB budget is spent. When both hold, the Stats page shows "Details for N titles are still being fetched; more tomorrow."
- A recommendations refresh records how many of its source titles had no details because none could be fetched yet. Both recommendation answers carry that count and whether today's budget is spent, and For You shows the same kind of note.
- One read of the user's budget row per answer, only when something is pending; no new TMDB call, and no change to the budget, the caps or what gets fetched.

## Capabilities

### New Capabilities
<!-- none -->

### Modified Capabilities
- `watch-stats`: Stats says when titles still wait for details because today's budget is spent.
- `recommendation-refresh`: a stored result records titles left without details, and the page says so when the budget is spent.

## Impact

- Backend: `tmdb_budget.py` (a read-only `spent_today(user_id)`), `stats_views.py` (`metadataPending`, `tmdbBudgetSpent`), `models.py` + migration `0038` (`UserRecommendationCache.details_pending`), `recommendations.py` (count after the fill, stored on save, returned as `detailsPending` and `tmdbBudgetSpent`), tests.
- Frontend: `StatsPage.tsx` and `RecommendationsPage.tsx` notes, the Stats DTO and `RecommendationsResponse` type, Jest tests; e2e mocks (`MOCK_STATS`, TS stats and recommendation mocks) gain the new fields, which `test_e2e_mock_shapes` checks against the real response.
- No dependency.
