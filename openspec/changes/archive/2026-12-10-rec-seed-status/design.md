## Context

`_seeds(user)` builds seeds in Python from every watched and rating row; `SeedData` then drops shelf titles. The response helper `_recommendations_response` serves the stored row (or pending/unavailable) and knows nothing about seeds. The page computes `seedCount` from `watchedList` and `RatingsContext` and gates on `isDataLoading`.

## Goals / Non-Goals

**Goals:** one seed rule, on the server; the page's empty state no longer waits for or depends on the ratings load.

**Non-Goals:** changing the welcome page (it judges ratings made on that page before any result exists); storing the count on `UserRecommendationCache` (it would be stale right after a library change, which is exactly when the empty state matters).

## Decisions

- **Counted live, by DB aggregates, on every answer.** `seed_count(user)`: `WatchedEntry` count plus `RatingEntry` rows with `user_rating > LIKED_ABOVE` that have no watched row and no `AbandonedEntry` row for the same `(media_id, media_type)` (`~Exists(...)` subqueries). Watched titles are never on the shelf (a watched add deletes the shelf row), so no shelf check on that side. Two indexed `COUNT`s per poll; the page polls every few seconds only while pending.
  - Alternative: load `_seeds(user)` per answer. Rejected: it reads every row (up to 20,000 each) to produce a number.
  - A test builds mixed fixtures (watched+rated, rated low, shelved and rated, rated only) and asserts `seed_count(user) == len(SeedData(user, h).seeds)`, so the two can't drift.
- **Short-circuit at 0.** `_recommendations_response` computes the count first; at 0 it returns `{status: "ready", sections: [], seedCount: 0, detailsPending: 0, tmdbBudgetSpent: false}` without reading the row or calling `_start_refresh_if_needed`. This also stops a stale pre-clear row from being served in the window before the clear's refresh lands.
- **Frontend.** `RecommendationsResponse.seedCount: number`. The page keeps `seedCount` state from the for-you answer (personalized carries the same number; the first answer wins), saved in the session snapshot like the sections. Empty state when the for-you group answered and `seedCount === 0`; the page always fetches (it no longer skips the fetch when the local count is 0). `useRatingsContext`, `isLiked`, `ratingsFailed` and the `isDataLoading` gate on seeds go; the cards still read watched/watchlist state through `useAppContext` as before.

## Risks / Trade-offs

- [An old saved snapshot without `seedCount`] → treated as unknown: the page waits for the fresh answer before showing the empty state.
- [Two extra queries per poll] → indexed counts; negligible beside the row read already there.
