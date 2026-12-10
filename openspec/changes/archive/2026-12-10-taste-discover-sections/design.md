## Context

`_compute_for_you` builds `top_genres` (genre families by count) from the seeds' cached genres, then fills sections in order (loved, trending, genre, because, hidden gems, actor) through `filter_new`. `tmdb_client.discover(media_type, with_genres, page)` hard-codes `sort_by=vote_average.desc` and a vote floor; hidden gems builds its own params inline. `WatchedEntry` carries `original_language` and `release_year`, filled by `metadata_backfill`; rated-only seeds have neither (`TMDBMediaCache` holds genres and cast only).

## Goals / Non-Goals

**Goals:** taste-scoped versions of three discover queries, a fixed call count per refresh, no per-title fetches, no model change.

**Non-Goals:** a "finish in a weekend" series section (needs per-show episode counts); blind spots by genre (the genre sections already cover taste, and a gap genre is usually a dislike); user controls over which blind spots appear (dropped idea 147).

## Decisions

- **One family per type: `_first_family_for(media_type, top_genres)`** returns `with_genres` for the first family in `top_genres` that the type has (`genre_families.with_genres(media_type, [f])` not `None`), else `None`. Shared by gems, short movies and blind spots, so "the user's top genre that this type has" is computed one way.
- **`tmdb_client.discover(..., extra=None)`** merges extra params (runtime window, date range, language, vote window, vote floor override) over the defaults. Gems moves onto it with its window; one discover helper keeps result cleaning (`result_list`) and logging in one place.
- **Gems fallback** is a second call only when the scoped answer's `result_list` is empty, not when it's merely short: short is still personal; the fallback keeps today's behaviour for niche tastes.
- **Short movies**: `with_runtime.gte=60` (no shorts), `with_runtime.lte=100`, movie vote floor 100, sorted by vote average. Key `short-movies`, placed after the genre sections. Movies only: TV `with_runtime` filters episode length, which isn't "fits your evening".
- **Blind spots** read `data.watched` (already loaded in `SeedData`); entries with both fields set count toward the 20-title gate (`BLIND_SPOT_MIN_TITLES`). Decade candidates run newest first from the last full decade down to the 1960s; the first with zero watched titles wins. Languages: `BLIND_SPOT_LANGUAGES = ["ko", "ja", "fr", "es", "it", "hi", "de", "zh"]` with a name map in the same module (no `/configuration/languages` call). Dates: movies `primary_release_date.gte/lte`, TV `first_air_date.gte/lte`; language `with_original_language`. Vote floor as `discover`'s (100 movies, 50 TV). Keys `blind-decade-<year>` and `blind-lang-<code>`, after hidden gems. `BLIND_SPOT_MIN_ITEMS = 6` applies after `filter_new`; a dropped section reserves nothing (filter with a scratch reservation, commit only when kept).
- **Health:** each new call marks `health.mark_failed()` on a transport/`ValueError`, like its neighbours, so an outage result can't replace a fuller stored one.
- **Order of sections** stays loved, trending, genre, short movies, because, hidden gems, blind spots, actor: reservation order decides which section gets a contested title, and the new ones go after the sections users rely on most.

## Risks / Trade-offs

- [Thin answers for genre + language/decade] → the 6-title floor drops the section instead of showing two posters; the live checks catch a query that is thin for a common genre.
- [Year/language not yet backfilled for a new import] → the 20-title gate counts only entries with both fields, so a half-filled history shows no blind spot rather than a false one.
- [More calls per refresh] → at most 5 more discover calls in a background job already making ~20; no change to request budgets.
