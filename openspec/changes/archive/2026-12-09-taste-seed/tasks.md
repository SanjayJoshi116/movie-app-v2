## 1. Rated titles seed recommendations (backend)

- [x] 1.1 Add the `Seed` dataclass and a `_seeds(user)` helper in `recommendations.py`: one seed per watched entry, plus one per rating above 4 on an unwatched title; return the ratings list too for `rating_map` and exclusion
- [x] 1.2 Make `_fill_media_cache` take seeds (sort missing by `(seen_at, media_type, media_id)` newest first, budget from `seeds[0].user_id`); update its other callers
- [x] 1.3 `_compute_for_you`: run over seeds (empty → `[]`), genre/loved/cast counts and "Because you" picks as today; label "Because you rated …" for rated-only seeds via `media_label`
- [x] 1.4 `_compute_personalized`: add rated-only seeds with genres from their `TMDBMediaCache` rows (filled through `_fill_media_cache`, failure marks `health`), weighted by their rating; min 3 usable rows across both kinds
- [x] 1.5 Tests: ratings-only account gets For You sections with a "Because you rated" label and none of the rated titles in results; only low ratings → no sections; watched+rated title labelled "watched" and counted once; four rated-only titles with genres build taste sections; blank rated title labelled "Because you rated Untitled (#id)"; the fill cap and budget apply across watched and rated seeds together

## 2. Welcome page (frontend)

- [x] 2.1 Create `src/pages/WelcomePage.tsx` per design: `usePageTitle("Welcome")`, trending movie + TV page 1 in parallel through `fetchTrending`, interleaved and deduped by `titleKey`, a superseded-response guard, skeleton → `LoadError` with Retry → empty message → grid; tiles are buttons with poster/`PosterPlaceholder`, title, score badge from `RatingsContext`, and the aria-labels from the spec
- [x] 2.2 Wire `RatingModal` with `set`/`remove` from the ratings context (toast after `await`, rethrow on failure), a per-visit rated counter, and the onward buttons ("Show my recommendations" → `/recommendations` when ≥ 1, else "Skip for now" → `/movies`); styles in `App.css` with `FONT_SIZE`/theme tokens, responsive `Row`/`Col` grid
- [x] 2.3 Add the `/welcome` route in `App.tsx` (lazy, `ErrorBoundary`, signed-in guard); confirm `navSection("/welcome")` highlights nothing
- [x] 2.4 `RegisterPage.tsx`: navigate to `/welcome` with `replace` after success
- [x] 2.5 `RecommendationsPage.tsx`: `hasSeeds` from watched plus ratings above 4 on unwatched titles; wait for ratings `hasLoaded` (ratings error with nothing watched → `LoadError` with the ratings reload); empty state adds the `/welcome` link; the "based on" line counts watched + rated-only
- [x] 2.6 Jest: WelcomePage (interleave + dedupe, rate saves and shows the score, failed save keeps no badge, load error + Retry, onward button switches at 1); RecommendationsPage (ratings-only shows recommendations, nothing shows the empty state with the welcome link, waits for ratings); RegisterPage navigates to `/welcome`

## 3. e2e, live check note, docs

- [x] 3.1 Update register-flow e2e (TS and Python) for the `/welcome` landing; add an e2e spec for the welcome page with mocked trending and a rating POST
- [x] 3.2 `test_tmdb_live.py`: note WelcomePage beside the hero banner in `test_hero_banner`'s comment (same requests)
- [x] 3.3 README features, CLAUDE.md (recommendations bullet: rated-only seeds; the welcome page in the conventions), CHANGELOG `[Unreleased]`, ideas.md (95 and 141 part 1 to Done, 141 keeps parts 2–3, 204 refers to `/welcome`)
- [x] 3.4 Run `npm run typecheck`, `npm run lint`, Jest, `ruff check backend/`, `makemigrations --check --dry-run`, backend pytest (`DEBUG=True`), and the touched e2e specs
