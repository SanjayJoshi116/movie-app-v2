## Why

Stats' Hours Watched only counts watches that have a runtime, and only Mark as Watched stores one. An imported library therefore shows almost none: in the local dev library 2,091 of 2,150 watches have no runtime. The server already asks TMDB for each of those titles to fill genres, language and year, and throws the runtime in the answer away (ideas.md 15, first part; also what "Tonight", idea 11, needs).

## What Changes

- The background metadata fill also stores a runtime on watched titles that have none, by the same rule Mark as Watched uses: a movie's runtime, or for a show its episode count times its episode length.
- A runtime already on a watch is never changed.
- The shared title details keep the runtime too, so one TMDB answer still serves every user and both readers.
- A title TMDB gives no runtime for is asked again after 30 days, like a title without genres.
- One background fill from Stats covers up to 500 titles instead of 100, in batches of 100 that stop at the first failure. At 100, a library of 2,000 would need more than 20 Stats visits. The daily budget of 1,000 is unchanged.
- Stats says how many watches still have no runtime, and the Hours Watched tooltip explains where runtimes come from.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `title-metadata`: the fill covers runtimes, the shared details carry them, and a background run covers up to 500 titles.
- `watch-stats`: titles waiting for a runtime count in the "more tomorrow" note, and Hours Watched says what it leaves out.

## Impact

- Backend: `models.py` and one migration (`TMDBMediaCache.runtime_minutes`, `WatchedEntry.runtime_checked`), `tmdb_client.py`, `media_cache.py`, `metadata_backfill.py`, `stats_views.py`.
- Frontend: `StatsData`, `StatsPage.tsx`, the Stats mocks in both e2e suites.
- No new TMDB request: the same two detail calls are read further. Titles already filled are fetched once more, within the daily budget.
- The backup, CSV and Watched page show the filled runtimes with no change of their own.
