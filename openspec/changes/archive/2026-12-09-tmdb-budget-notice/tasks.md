## 1. Backend

- [x] 1.1 `tmdb_budget.py`: `spent_today(user_id)` (read-only: today's row with `used >= DAILY_TITLE_FETCHES`), with tests for no row, an earlier day, partly used and used up
- [x] 1.2 `stats_views.py`: count entries where `entry_needs_metadata` holds (reuse the existing pass), return `metadataPending` and `tmdbBudgetSpent` (budget read only when the count is above 0)
- [x] 1.3 `models.py`: `UserRecommendationCache.details_pending = PositiveIntegerField(default=0)`; generate migration `0038` with the Django env's interpreter and check its header says Django 5.2
- [x] 1.4 `recommendations.py`: after the fill, count seeds whose `SeedData.rows` entry is `None`; pass it through `compute_and_save` to `save_recommendations`, written with the sections (a kept or superseded row keeps its own)
- [x] 1.5 `_recommendations_response`: return `detailsPending` (row's count, 0 without a row) and `tmdbBudgetSpent` (read only when the count is above 0)
- [x] 1.6 Tests: Stats with pending entries and a spent / unspent / missing budget row; settled entries not counted; a refresh with a spent budget stores the right count and both endpoints return it; a kept-outage save keeps the old count; no TMDB call in either answer

## 2. Frontend

- [x] 2.1 Types: the Stats DTO gains `metadataPending: number; tmdbBudgetSpent: boolean`; `RecommendationsResponse` gains `detailsPending: number; tmdbBudgetSpent: boolean`
- [x] 2.2 `StatsPage.tsx`: an info `Alert` above the charts when `metadataPending > 0 && tmdbBudgetSpent`: "Details for N titles are still being fetched; more tomorrow." (N locale-formatted)
- [x] 2.3 `RecommendationsPage.tsx`: the same kind of note above the sections from the For You answer: "For You is built from part of your library for now; details for N more titles are fetched tomorrow."
- [x] 2.4 Jest: each note shows only when both facts hold, and not on a missing or zero count
- [x] 2.5 e2e mocks: `MOCK_STATS` (Python) and the TS stats and recommendation mocks gain the new fields (0 / false), so `test_e2e_mock_shapes` and the strict catch-all stay green

## 3. Docs and checks

- [x] 3.1 `CLAUDE.md` (background fetch budget bullet): the two answer fields, `spent_today`, and that the recommendations count is stored per result; README Stats/Recommendations lines
- [x] 3.2 Run `npm run typecheck`, `npm run lint`, Jest, `ruff check backend/`, `makemigrations --check --dry-run`, backend pytest (`DEBUG=True`), and the touched e2e specs (`stats`, recommendations)
