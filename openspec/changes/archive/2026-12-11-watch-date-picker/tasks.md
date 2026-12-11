## 1. Backend

- [x] 1.1 `WatchedEntrySerializer.watchedAt`: optional, nullable input with `_validate_not_future` and `_validate_not_before_1900`; drop it from `read_only_fields`
- [x] 1.2 `watched_views.watched_list` POST: store `watched_at` from the validated data, else `timezone.now()`, inside `get_or_create`'s defaults
- [x] 1.3 (written in `test_watched.py`, passed 2026-12-11) Tests: a past time is stored (201), a future time is 400 naming `watchedAt`, before 1900 is 400, null/missing is now, an existing entry keeps its time (200); run them plus the existing watched view tests, `ruff check backend/`, `makemigrations --check --dry-run`

## 2. Frontend

- [x] 2.1 `WatchedInput` / `WatchDetails` gain `watchedAt?: string`; `useWatched.addRaw` sends it and inserts the returned entry by `watchedAt` (newest first, new entry first on a tie)
- [x] 2.2 `MarkWatchedModal`: "Watched on" `Segmented` (Today / Yesterday / Pick a date) and `DatePicker` (`DD-MM-YYYY`, no future, not before 1900); confirm computes noon local of the chosen day, nothing for Today; reset on open
- [x] 2.3 Check every `MarkWatchedModal` caller (`MediaCard`, `MovieDetails`, `TVShowDetails`, `RecommendationsPage`, `WatchlistPage`) forwards `watchedAt` into `addToWatched`
- [x] 2.4 (written, passed 2026-12-11) Jest: modal sends no date for Today, noon-local ISO for Yesterday and a picked day, disables future days; `useWatched` inserts a past-dated entry in order; one caller path end to end
- [x] 2.5 (written as `e2e/watch-date.spec.ts`, passed 2026-12-11) E2E (TS): mark a title watched with a picked date, assert the POST body's `watchedAt` and the Watched page date; mocks updated for the new field

## 3. Verify and docs

- [x] 3.1 `npm run typecheck`, `npm run lint` (clean on the changed files), the changed Jest files (passed 2026-12-11)
- [x] 3.2 (passed 2026-12-11, driven with Playwright against `npm run dev` and a throwaway account: Fight Club marked watched for 20-12-2025 from its page; Watched shows 20-12-2025, the Stats heatmap reads "20-12-2025 — 1 item" (21-12-2025 — 0), and the rate queue offers it) Drive it with `npm run dev`: mark a movie watched for a date last year, check Watched, Stats heatmap and the rate queue
- [x] 3.3 CLAUDE.md "Mark as Watched" bullet: the date choice and the noon-local rule; README feature line
