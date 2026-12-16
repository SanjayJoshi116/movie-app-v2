## Context

`metadata_backfill.backfill_entries` fills `genre_ids`, `original_language` and `release_year` on `WatchedEntry`. It copies from a fresh `TMDBMediaCache` row when that row has a language, else fetches through `tmdb_client.fetch_title_details` (pool threads, HTTP only), then stores the entry and upserts the cache row on the calling thread. `get_details_with_cast` requests `/movie/{id}` or `/tv/{id}`, whose answers carry `runtime`, or `number_of_episodes`, `episode_run_time` and `last_episode_to_air`; `parse_title_metadata` doesn't read them. Stats starts the fill with `request_backfill` (single-flight per user, two slots per process); a recommendation refresh calls `backfill_entries` itself. Both take grants from `tmdb_budget` (1,000 a day). `CACHE_TTL_DAYS` is 7. The client's rule for a runtime is `prefillRuntime` (`src/utils/watchRuntime.ts`). There is no endpoint that edits a watch, so a stored runtime changes only by removing and adding the watch.

## Goals / Non-Goals

**Goals:** true Hours Watched for imported libraries, with no extra kind of TMDB request; runtimes in the shared cache for later readers.

**Non-Goals:** editing a runtime by hand; runtimes on watchlist items (idea 11 reads the cache); telling a filled runtime from a typed one.

## Decisions

- **`parse_title_metadata` returns `runtime_minutes`**: a positive whole number, or 0 when TMDB gives nothing usable. It mirrors `prefillRuntime` (booleans, strings, negatives, a non-list `episode_run_time` and anything over `INT32_MAX` count as nothing). Both sides get the same table of cases in their tests, so a drift between the two rules shows.
- **`TMDBMediaCache.runtime_minutes`** (nullable, `>= 0` check constraint): null means the row is older than this column, 0 means TMDB has none. It is the same "null means never asked" marker `original_language` uses.
- **`WatchedEntry.runtime_checked`** (boolean, default false) records that TMDB was asked. The alternative, storing 0 on the watch, would be a placeholder that reaches the CSV, the backup and the API as if the user had typed it. `metadata_checked_at` alone can't serve: existing rows have it set from before runtimes were read.
- **When an entry needs a runtime:** `runtime_minutes` is null, the entry isn't `metadata_settled`, and either `runtime_checked` is false or `metadata_checked_at` is 30 days old. `entry_needs_metadata` becomes "needs the basics or needs a runtime", so Stats' pending count follows by itself.
- **Writing:** `_entry_fields(entry, details, checked_at)` adds `runtime_minutes` only when the entry has none and the answer is above 0, and always sets `runtime_checked`. It writes genres, language and year only when the entry needs them: a title refetched just for its runtime may have left TMDB since, and a 404 would blank good data. A cache row copied as `not_found` settles the entry as today.
- **Copying:** a fresh row is usable when it has a language and, if the entry needs a runtime, a non-null `runtime_minutes`. Otherwise the title is fetched, as the language rule already does.
- **Order:** entries missing the basics first, then those missing only a runtime, each newest watch first, so a new import isn't queued behind an old library's runtimes.
- **Run size:** `_run_backfill` calls `backfill_entries` up to 5 times over the same loaded entries (updated in place) and stops when a batch reports a failure, fetches nothing, or the budget is spent. `backfill_entries` keeps its 100 cap, and a refresh passes `runtimes=False`, so it fetches only titles missing genres, language or year, as before. It needs to report whether it fetched anything; returning a small named tuple (`complete`, `fetched`) beats a module counter. Recommendations don't use runtimes, so a refresh must neither wait for those fetches nor count their failures as an outage. Raising `MAX_PER_RUN` itself was rejected: it would also lengthen the refresh.
- **Stats:** `runtimeMissing` is counted from the already loaded list. The card shows "12 titles not counted" under the figure; the tooltip text is rewritten.

## Risks / Trade-offs

- [A user who left the runtime blank on purpose gets one filled in] → blank reads as "unknown" everywhere in the app today, and the tooltip says where runtimes come from.
- [A show's figure is the whole series, even one still running] → the same estimate the dialog prefills; the tooltip says it's an estimate.
- [Refetching an old library spends the daily budget that For You's cache fill shares] → each fetch also renews the shared row For You needs, so it isn't spent twice.
- [A longer run holds one of two backfill slots, with its database connection] → it stops at the first failure, so an outage ends it after one batch, and other users' runs wait without a connection as they do now.

## Migration Plan

One migration adds both columns and the constraint; no data step, since the fill repairs rows over time. Rolling back drops the columns and keeps the runtimes already filled.
