## Context

Watchlist, watched and list-item rows each copy `title`, `poster_path` and `vote_average`; `RatingEntry` copies `title` only. Only the watchlist accepts a `PATCH` today (unused by the frontend); watched rows and list items accept only `DELETE`. Detail pages load the full title through one appended request (`fetchMovieDetails`/`fetchTVDetails`), and the four library hooks hold every row in memory, so the client can tell "stale" without asking the server.

## Goals / Non-Goals

**Goals:** one write per stale title visit, none for an up-to-date one; never a TMDB call; no effect on recommendations.

**Non-Goals:** the background refresh of idea 122 step 2; refreshing titles the user never opens; refreshing followed people's names or episode data.

## Decisions

- **One endpoint per title, not a PATCH per row.** `POST /api/library/snapshot/` with `{mediaId, mediaType, title, posterPath, voteAverage}` runs up to four `QuerySet.update()` calls (watchlist, watched, list items through `user_list__user`, rating title) in one transaction. Alternative (PATCH on each collection's detail route) would cost up to 2 + N requests per visit and needs new PATCH routes on watched and list items that would also have to refuse every other field. `.update()` sends no `post_save`, so `signals.py` starts no refresh, which is what we want: genres and seeds don't come from these fields.
- **Server applies the same "only if better" rules as the client.** Each update filters to rows that actually differ (`poster_path` only when the new one is non-blank; `title` only when non-blank after trim; score when stored is 0 and new > 0, or `abs(diff) >= 0.1`, expressed as a `Q` on the stored value). The response is `{updated: <row count>}`. The client rule decides whether to send at all; the server rule makes a stale or racing client harmless.
- **Input through a small serializer** reusing `MediaIdentityMixin`, `FiniteFloatField` (0–10), `max_length=500` for title and poster, matching the bulk serializers' bounds (CLAUDE.md "Serializer input bounds"). Default user throttle; no new scope (one call per detail visit at most).
- **Client: `snapshotUpdate(stored[], loaded)`** in `src/utils/librarySnapshot.ts` returns the fields to send, or `null`. Detail pages gather the stored copies from the four contexts (`isIn`-style lookups by `titleKey`) after the details load settles, and call `refreshSnapshot()` once per loaded id (a ref keyed by `titleKey`, so StrictMode's replay and a re-render don't send twice). Only a load whose details carry a non-blank title runs it.
- **Local apply.** Each hook gains `applySnapshot(id, type, fields)` that maps its in-memory rows through the setter wrapper (so queued writes read the new value). It runs after the request succeeds, under `isCurrentSession(gen)`. No inflight slot: this write never conflicts with an add/remove in a way the user can see (an update on a row removed meanwhile matches zero rows server-side and nothing locally).
- **Failure is silent.** It's a background improvement; a toast on a detail page for something the user didn't ask for would be noise. `catch` swallows after the session check. This is the one write in the app without visible feedback; the spec states it.

## Risks / Trade-offs

- [A `STALE` proxy answer (TMDB outage) could carry older values than the stored copy] → acceptable: the saved copy is at most 7 days old, and the score rule needs a 0.1 step; posters are never blanked.
- [Title changes (TMDB renames, localized titles) rewrite the user's stored title] → intended; that is what "up to date" means. Ratings follow so the rate page and Stats agree.
- [Extra request on a detail visit] → only when stale; most visits send nothing.

## Migration Plan

None (no schema change). Rollback is removing the call; stored values stay valid.
