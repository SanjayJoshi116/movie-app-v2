## Context

`MovieDetails.tsx` and `TVShowDetails.tsx` each build, line for line, the backdrop hero, the glass card with Back, the poster, the title, the action row (watchlist and watched icon buttons, Rate, Add to List, `DidNotFinishButton`), the follow nudge after a high rating, and three dialogs (`RatingModal`, `AddToListModal`, `MarkWatchedModal`) with their handlers. They differ only in:

- the type and the title field (`title` vs `name`) and Back's fallback (`/movies` vs `/tv`);
- the rate button's name ("Rate this movie" / "Rate this show");
- the movie's collection link after the actions;
- the facts below the actions: runtime, budget and certification for a movie; seasons, episodes, networks and air dates for TV;
- the TV-only episode tracker and finish-show offer, which open the same `MarkWatchedModal`.

The rating dialog's save/remove handlers are repeated in five places (the two detail pages, `WatchlistPage`, `WelcomePage`, `RatingsPage`) with four different toast texts. A first attempt to fold Welcome's two handlers into a helper failed `WelcomePage.test.tsx` on every run, and the cause was never found (BUG_BACKLOG item 67's skipped list).

## Goals / Non-Goals

**Goals:**
- One place for the detail page's top half and its dialogs. A detail-page action added later is written once.
- One save/remove path for every rating dialog, with one wording.
- The detail pages look and behave exactly as before, apart from the toast text.

**Non-Goals:**
- Merging the sections below the header (Where to Watch, Cast, grids, Trailers, Images, Reviews). They are already shared components called in the same order.
- Merging `MovieDetailPage`/`TVDetailPage` (load, title, error states).
- Changing what the facts rows show.

## Decisions

1. **A hook owns the actions, a component draws them.** `useTitleActions(summary)` holds the three dialogs' open state, the follow-nudge state and the write handlers. It returns `openRating()`, `openMarkWatched()` and the current flags. `<DetailHeader actions={…} summary={…} extraActions={…} nudge={…}>{children}</DetailHeader>` renders the hero, Back, poster, title, action row, nudge and the `children` slot (overview, facts, descriptions, genres, and the TV episode tracker). `DetailHeader` also renders the three dialogs (`TitleDialogs`, a local component), once per page.
   - *Why not one component that owns everything:* the TV page's finish-show offer (inside the TV-only slot) has to open the mark-watched dialog, and "Your take" (`your-take-card`, which sits in the Reviews section far below the header) has to open the rating dialog. Both need the open functions outside the header. Render props or an imperative ref would do it less plainly.
   - `summary` is `{ id, type, title, posterPath, backdropPath, voteAverage }`, built by each page from its detail answer (`title` vs `name`). The nudge candidates stay computed by the page (`nudgeCandidates(type, detail)` needs the full answer) and are passed in.

2. **`useRateTitle({ onSaved, onRemoved })` returns `save(target, score, review)` and `remove(target)`.** `target` is `{ id, type, title }`. Both functions use the ratings context, show the toast after the `await`, show `getApiError(err, fallback)` and rethrow, so `RatingModal` stays open on failure. The label is `mediaLabel(title, id)`, used both in the toast and as the title sent on save (the endpoint refuses a blank one, as the Watchlist and Ratings page already handle).
   - The target is passed per call, not bound when the hook is created. The Ratings page's row delete and the Welcome grid each serve many titles from one hook.
   - `onSaved(target, score)` is where a caller adds its own follow-up: the detail page opens the follow nudge at `NUDGE_MIN_RATING`, and Welcome marks the tile rated. `onRemoved(target)` is Welcome's unmark.
   - Wording: "Rated {label} {score}/10" (already on three callers) and "Removed your rating of {label}" (names what was removed, like the card buttons name their title).

3. **Welcome's test failure was a timeout.** `WelcomePage.test.tsx` had no file timeout, and its rating test took about 4.5 s alone against Jest's 5 s default. It timed out on loaded runs: CI at 0.45.0, and 3 of 4 local runs. The earlier folded handlers most likely only added enough time to fail on every run. The file now sets `jest.setTimeout(20_000)` like the other antd-heavy tests (fixed with the CI repair on 2026-12-11), so the extraction can proceed. If it still fails, the next lead is `resetMocks` emptying the module-level `mockRatings.get`.

## Risks / Trade-offs

- [The refactor changes a page that many e2e specs drive] → Accessible names, button order and text stay the same. The e2e specs that touch detail pages (`detail-and-nav`, `follow-nudge`, `finish-show`, `did-not-finish`, `collection`, `write-feedback`, `watch-date`) are the check, run in CI.
- [Specs and tests that read the old toast text] → Updated in the same change: `RatingsPage.test.tsx`, `e2e/write-feedback.spec.ts` and `e2e/python/test_ratings.py` ("Rating saved").
- [`useTitleActions` re-creates handlers each render] → The detail pages aren't memoized grids, so this costs nothing. Handlers that `RatingModal` receives don't need to be stable.
