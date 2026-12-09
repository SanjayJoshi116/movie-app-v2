## Context

`tmdb_proxy` fetches, caches a `200` answer in the `tmdb` alias, and returns it (`tmdb_proxy_views.py`). The two detail calls are `fetchMovieDetails` (`credits,images,videos,recommendations,reviews,similar,watch/providers,release_dates`) and `fetchTVDetails` (`external_ids,similar,recommendations,videos,aggregate_credits,images,reviews,watch/providers`) in `src/api/tmdb.ts`. Their readers: `MovieDetails.tsx` (cast `slice(0, 15)`, directors from `crew` filtered on `job === "Director"`, backdrops `slice(0, 10)`), `TVShowDetails.tsx` (cast `slice(0, 15)`, creators from `created_by`, backdrops `slice(0, 10)`), and `MarkWatchedModal` (runtime fields and `watch/providers` only). Measured part sizes for `movie/550`: `watch/providers` 81 KB, `credits` 77 KB, `images` 66 KB; for `tv/1396`: `aggregate_credits` 156 KB, `images` 59 KB.

## Goals / Non-Goals

**Goals:**
- Cut what the detail pages download and what each cached entry holds, with no visible change.

**Non-Goals:**
- Trimming `watch/providers` to the user's region. The region is a device preference the proxy doesn't receive; sending it would split the cache per region and the MarkWatchedModal and detail page would need the same param. Possible later, not here.
- Compression on `/api/` (BREACH, decided in `docs/ARCHITECTURE.md`).
- Trimming the backend's own TMDB calls (they don't go through the proxy).

## Decisions

- **Trim in the proxy, before the cache write.** Both the wire and the stored entry shrink, and the next change keeps entries for days. Trimming in the browser would save nothing on the wire.
- **Path match is exact:** `^(movie|tv)/\d+$`. Sub-resources (`movie/550/credits`, `tv/1396/season/1`, `person/287/images`) aren't detail answers and nothing reads them trimmed.
- **Fixed limits as module constants** (`DETAIL_CAST_LIMIT = 15`, `DETAIL_BACKDROP_LIMIT = 10`), named after what the pages render, with a comment pointing at the two components. A page that shows more must raise them; `CLAUDE.md`'s detail-page bullet says so.
- **Crew: Director only for movies, none for TV.** The movie page joins Director names; the TV page uses `created_by`. Keeping only matching crew rather than the first N keeps every director (co-directed films).
- **Defensive like the frontend guards:** a part that isn't a dict, or a list that isn't a list, is passed on untouched, so a malformed TMDB part fails only its own section, as `appended.ts` already handles.
- **Order kept:** slicing TMDB's list keeps billing order (`cast` is sorted by `order`) and TMDB's backdrop order, which is what the pages show first today.

## Risks / Trade-offs

- [A new section that reads more (for example a "Full cast" view or posters) silently gets the trimmed data] → the limits live in one place, named for their readers, and `CLAUDE.md` says to widen them; the shape guards render fewer items rather than failing.
- [Untrimmed entries already cached are served until they expire] → at most the 6-hour detail lifetime after deploy; no migration needed.
- [Other API clients of the proxy lose the full credits] → the proxy serves only this app's frontend.

## Migration Plan

Deploy as usual. Rollback: redeploy the previous image; trimmed entries cached in the meantime still carry every field the older frontend reads.
