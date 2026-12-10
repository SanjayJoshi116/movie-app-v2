## 1. Helper and types

- [x] 1.1 `src/types/tmdb.ts`: `last_episode_to_air` gains optional `season_number`/`episode_number`; `status` typed on the TV details
- [x] 1.2 `src/utils/finishShow.ts` `isFinalEpisode(progress, details)` with Jest tests (Ended/Canceled match, other statuses, missing fields, season mismatch, specials)

## 2. TV detail page

- [x] 2.1 `TVShowDetails.tsx`: inline offer in the episode-progress block when the derived condition holds; Mark as watched opens the existing `MarkWatchedModal`; Not now sets a page-local dismissed flag
- [x] 2.2 Jest component test: offer after a save reaching the final episode, not for Returning Series, not when watched, not while progress loads or failed, gone after a successful mark, stays gone after Not now

## 3. Checks and docs

- [x] 3.1 `test_tmdb_live.py` TV detail shape check asserts `status` and `last_episode_to_air.season_number`/`episode_number`; run `RUN_LIVE_TMDB=1 pytest -m live_tmdb -k tv_detail`
- [x] 3.2 TS e2e: TV page with progress at an ended show's final episode shows the offer and opens Mark as Watched (CI runs it)
- [x] 3.3 ideas.md 131 status; run typecheck, lint, changed Jest files
