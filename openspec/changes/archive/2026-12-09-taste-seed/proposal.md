## Why

A new account sees an empty For You page until it marks titles watched, and ratings alone seed nothing: `_compute_for_you` returns no sections without a `WatchedEntry`, and `_compute_personalized` needs three watched titles. That also leaves the TMDB library import (94, 0.35.0) invisible to recommendations, since it brings ratings with no watch dates. This change does both halves together, because either alone is useless: idea 141 part 1 (rated-but-unwatched titles seed recommendations) and idea 95 (after sign-up, rate a few titles you've seen).

## What Changes

- Recommendations seed from titles the user rated above 4 but never marked watched, beside watched titles: they count toward For You's genre, loved-genre and actor counts, can seed a "Because you rated <title>" section, and join the taste clusters, whose minimum of three usable titles now counts both. Their genres come from the shared title-details cache, under the existing fill cap and per-user daily TMDB budget.
- Watched titles keep their current rules (a watched title rated 4 or below still counts for genre frequency but never seeds; an unrated watched title still seeds). Rated titles stay excluded from every section.
- New signed-in page `/welcome`: "Rate a few titles you've seen", a grid of this week's trending movies and shows; tapping one opens the existing rating dialog and saves a rating (nothing is marked watched, so no watch dates are invented). It shows how many were rated and leads to For You (or, with none rated, to Movies).
- Registration lands on `/welcome` instead of `/movies`. The page is not in the navigation; For You's empty state links to it, so it stays reachable later.
- For You's empty state and its "based on N titles" line count rated seeds too, so an account with only ratings no longer reads "No watched titles yet".
- No model change or migration (no "seen the welcome page" flag: the page is shown only right after sign-up, which happens once per account).
- ideas.md: 95 and 141 part 1 move to Done; 141 keeps parts 2 and 3 (watchlist section, watchlist exclusion).

## Capabilities

### New Capabilities

- `taste-seed`: the welcome page after sign-up and For You's empty state pointing to it.

### Modified Capabilities

- `recommendation-sections`: titles rated but not watched seed sections and taste clusters; the seed section names a rated title "Because you rated".

## Impact

- Backend: `backend/userdata/recommendations.py` (`_compute_for_you`, `_compute_personalized`, `_fill_media_cache` taking seeds from either table). Tests in the recommendations suites.
- Frontend: new `src/pages/WelcomePage.tsx` and its route in `App.tsx`; `RegisterPage.tsx` navigation; `RecommendationsPage.tsx` empty state and seed count (reads `RatingsContext`); reuses `RatingModal`, `fetchTrending`, `PosterPlaceholder`, `LoadError`.
- TMDB: the page reuses `trending/movie/week` and `trending/tv/week`, already shape-checked by `test_tmdb_live.py`'s hero check.
- e2e: register flow specs (TS and Python) now land on `/welcome`; new spec for the page.
- Docs: README features, CLAUDE.md recommendations bullet, CHANGELOG, ideas.md.
