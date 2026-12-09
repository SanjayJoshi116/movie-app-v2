## Context

`recommendations.py` builds For You (`_compute_for_you`) and the taste clusters (`_compute_personalized`) from `WatchedEntry` rows only. Ratings are read as a `rating_map` that weights or filters watched rows, and rated titles are excluded from results. `_fill_media_cache(entries, health)` fetches `TMDBMediaCache` rows (genres, top cast) for entries, capped by `MAX_FILL_PER_RUN` and `tmdb_budget.take(entries[0].user_id, n)`, sorting missing ones by `(e.watched_at, e.pk)`. `_compute_personalized` takes genres from `WatchedEntry.genre_ids` (kept current by `backfill_entries`), not from the cache. Rating writes (single, delete, bulk) already trigger `schedule_refresh`. On the frontend, `RecommendationsPage` decides its empty state and fetch gating from `watchedList.length`. `RatingModal` (`components/watchlist/RatingModal.tsx`) is the shared rating dialog (half steps, optional review, holds while saving, stays open on failure), used by the detail pages and Watchlist through `RatingsContext`'s `set`/`remove`. `fetchTrending("movie"|"tv")` goes through `sharedGet`.

## Goals / Non-Goals

**Goals:**
- An account with ratings and no watched titles gets For You and taste sections.
- A new account can produce those ratings in under a minute, right after sign-up.
- No new model, migration, endpoint or TMDB request shape.

**Non-Goals:**
- 141 parts 2 and 3 (a watchlist-seeded section, excluding watchlist titles). They stay in ideas.md.
- Marking welcome-page picks watched, or a "seen the welcome page" flag.
- Changing Stats, hot takes or the rating queue (they already ignore unwatched ratings or count all ratings honestly).

## Decisions

**A small seed record for both tables.** A frozen dataclass `Seed(media_id, media_type, title, user_id, seen_at, rating, watched_entry)` is built once per compute: one per watched entry (`seen_at = watched_at`, `watched_entry` set), plus one per rating above 4 whose title isn't watched (`seen_at = rated_at`, `watched_entry = None`). Ratings of 4 or below on unwatched titles produce no seed. Everything that today iterates `watched` iterates seeds, so a watched-and-rated title appears once, as watched. `_fill_media_cache` takes seeds: it reads only `media_id`, `media_type`, `user_id` and a sort key, now `(seen_at, media_type, media_id)` (pk differs per table). One call per compute over all seeds keeps the single cap and budget grant.

**For You.** `if not seeds: return []`. Genre counts, loved genres (rating ≥ 7) and the 20-title cast sample run over seeds with the same rules. "Because you" picks: top 3 by rating then 2 by recency, as today, over seeds that are liked enough (unrated watched titles stay eligible; rated-only seeds are > 4 by construction). Label: "Because you watched …" when `watched_entry` is set, else "Because you rated …", both through `media_label`. The section key stays `because-<type>-<id>`, unique either way.

**Taste clusters.** Watched seeds keep their path (`backfill_entries` on the watched entries, genres from `WatchedEntry.genre_ids`). Rated-only seeds take genres from their `TMDBMediaCache` row, filled through `_fill_media_cache` over the rated-only seeds (watched titles are not fetched twice: the backfill covers them). A rated-only seed whose row is missing or genre-less is left out, like a genre-less watched title. The min-3 rule counts usable rows of both kinds. A failed fill marks `health` as the For You fill does, so `save_recommendations` keeps a better stored row.

Alternative considered: writing rated-only titles' genres into a new column on `RatingEntry`. Rejected: a migration and a second backfill path for data the shared cache already holds.

**Welcome page, not a wizard step in Register.** Register stays an account page on `AuthStage`; on success it navigates to `/welcome` (replace). The page is an ordinary signed-in route (`ErrorBoundary`, `usePageTitle("Welcome")`), outside `navSection`. It loads `fetchTrending("movie")` and `fetchTrending("tv")` page 1 in parallel, interleaves them (movie, show, …), and dedupes by `titleKey`. Each tile is a `<button>` with the poster (`POSTER_URL`, `PosterPlaceholder` fallback) and title, `aria-label` "Rate <title>" or "Change rating: <title>, rated N". It is a button, not a `CardLink`, because it opens a dialog instead of navigating. Its score badge reads `RatingsContext`, so a title already rated elsewhere shows its score too. The dialog is `RatingModal` with the same `onSave`/`onRemove` pattern as `MovieDetails` (toast after `await`, rethrow on failure). Its half-step scale matches every other rating surface, rather than a separate 1–10 tap row. The page's counter counts titles rated during this visit (a `Set` of keys added on successful save, removed on remove). Onward: a primary "Show my recommendations" to `/recommendations` once the counter is ≥ 1, otherwise "Skip for now" to `/movies`.

**For You's empty state.** `hasSeeds = watchedList.length > 0 || ratings with score > 4 on a title not in watched`. The page waits for the ratings context's `hasLoaded` as well as the watched load (skeleton meanwhile; a ratings error with no watched titles shows `LoadError` with the ratings retry, like the watched error). The empty state's text adds "Rate a few titles you've seen" linking to `/welcome`. The "Recommendations based on N watched titles" line becomes "based on N titles you've watched or rated".

**TMDB.** No new request shape: the trending endpoints are the hero banner's, already in `test_tmdb_live.py`'s `test_hero_banner`. Its comment gains the welcome page as a second user.

## Risks / Trade-offs

- [A user rates titles they haven't seen to "train" For You] → harmless; those ratings are theirs and appear in Ratings and Stats' rating average, as any rating does.
- [Rated-only fills compete with watched fills for the 200-title cap] → one sort over both, newest first, so a fresh account's welcome picks fill on the first refresh. Heavy users already at the cap gain nothing new to fetch except their unwatched ratings.
- [Twelve-plus rating writes in a minute each trigger a refresh] → `request_refresh` coalesces per user (one running plus one follow-up).
- [e2e register tests asserted `/movies`] → updated to `/welcome`; the welcome page's trending calls fall to the `/api/tmdb/**` catch-all's empty page unless a test mocks them.

## Migration Plan

None. Existing users with unwatched ratings get richer For You at their next refresh.

## Open Questions

None.
