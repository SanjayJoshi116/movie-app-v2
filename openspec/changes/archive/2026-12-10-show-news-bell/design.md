## Context

The poll (`new_release_notifications`) calls `_fetch_followed_people_credits(..., max_fetch=40, budget_seconds=15, summary_only=True)`, builds window items with `_window_items`, and marks unread by `(id, media_type)` keys in `NotificationCheckpoint.seen_items` (`_seen_keys` keeps any 2-element list). gunicorn `--timeout 30`; `test_notifications` pins the budget at ≤ timeout − 10. `EpisodeProgress` is one row per show (up to 20,000 per user). TMDB `/tv/{id}` returns `status`, `last_episode_to_air` and `next_episode_to_air` (each with `season_number`, `episode_number`, `air_date`), `name`, `poster_path`, `seasons[]`.

## Goals / Non-Goals

**Goals:** show news without growing the poll's time bound; one cached fact set per show for all users; spoiler-safe items; no migration.

**Non-Goals:** the Up Next hub (13; it will read the same cache); per-episode history ("you missed 3 episodes"); news for shows only on the watchlist (no progress means no "next" to compare).

## Decisions

- **One deadline for both fetch sets.** `_fetch_followed_people_credits` takes `deadline` (absolute monotonic) besides `budget_seconds`; the poll computes `deadline = now + NOTIFICATIONS_BUDGET_SECONDS` once and passes it to the person fetch and then the show fetch, which uses whatever time is left. People go first (existing behavior); shows fill the rest. The budget constant and its pin don't change.
  - Alternative: a separate show budget. Rejected: person 15 s + show N s breaks the `≤ timeout − 10` pin or shrinks the person budget.
  - Alternative: interleave both in one queue. More code for little gain; with caching, steady-state polls fetch few of either.
- **`show_news.py`** owns: `_show_key(id) = "show:v1:<id>"`, `_fetch_show(id)` (HTTP only, through `tmdb_client._get`, cleaned to `{name, poster_path, status, last: [s, e, date] | None, next: [s, e, date] | None}` with type checks; a body that isn't usable raises `ValueError`), `cached_shows(ids)` (cache only) and `fetch_shows(ids, deadline, max_fetch=20)` on `FOLLOWED_POOL` with `FETCHES_PER_CALL`, results cached on the request thread, late results kept like person credits (`_late_results`-style dict, emptied by `conftest`). 404 → cached `{}`. TTL 6 h.
- **Which shows:** `EpisodeProgress` rows for the user ordered `-updated_at, -id`, first 500 (`SHOW_NEWS_MAX_SHOWS`), minus watched TV ids (one `WatchedEntry` query on those ids, like `watched_keys`). Cache read of 500 keys is one `get_many`.
- **Items** (`_show_items(progress_rows, facts, today)`):
  - episode: `last` exists, `(last.s, last.e) > (progress.s, progress.e)`, `today - 30 ≤ last.date ≤ today` → `{kind: "episode", id, type: "tv", title, posterPath, releaseDate: last.date, season, episode}`; key `[id, "tv:ep:<s>:<e>"]`.
  - season: `next` exists, `next.e == 1`, `next.date ≥ today` → `{kind: "season", ..., releaseDate: next.date, season}`; key `[id, "tv:season:<s>"]`.
  Merged with release items (`kind: "release"`), sorted by date descending, capped at `MAX_ITEMS` together. String-typed second slot keeps keys distinct from `(id, "tv")` release keys and fits `_seen_keys` with no schema change.
- **Mark-seen** records shown show keys (cache only) before the existing set, under the same `MAX_SEEN_ITEMS` cap.
- **Cache alias** `show_status`: dev LocMem `LOCATION: "show-status"`, `MAX_ENTRIES 5000`; prod `DatabaseCache` `show_status_cache`, `MAX_ENTRIES 20_000`. Own alias per CLAUDE.md ("bulky or user-growable cached data gets its own alias"). No new env var.
- **Season link:** `TVDetailPage` reads `season` from the query through `parseIntParam`; `EpisodeGuide` gets `initialSeason` and its one-time first-season pick prefers it when the show's `seasons` contain it. Items link through `CardLink` with `to="/tv/<id>?season=<n>"`.

## Risks / Trade-offs

- [A slow person fetch leaves no time for shows] → shows are cached for 6 h and later polls fill them; the bell is eventually complete, same model as people.
- [Show facts up to 6 h stale] → a new episode shows up within 6 h of airing; acceptable for a bell.
- [Users with >500 tracked shows] → the most recently updated 500 cover active viewing; documented limit.
- [Pool pressure] → shows share `FOLLOWED_POOL` and `FETCHES_PER_CALL`; one poll still runs at most 5 fetches at once.

## Migration Plan

Deploy; `createcachetable` makes `show_status_cache` on start (both startup paths already run it). No data migration. Rollback leaves an unused table.
