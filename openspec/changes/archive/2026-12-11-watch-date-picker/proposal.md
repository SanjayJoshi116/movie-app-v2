## Why

A watch can only be logged as "now". `MarkWatchedModal` has no date field and the single watched add treats `watchedAt` as read-only, so a film seen last Friday, or ten years ago, lands on today in the heatmap, monthly activity, the "watched ↓" order and the rate queue. Only a CSV import can set a date today (ideas.md F2, idea 63).

## What Changes

- Mark as Watched gets a "Date watched" control (the platform field already uses "Watched on"): Today (default), Yesterday, or a picked date (no future dates, nothing before 1900).
- The single watched add (`POST /api/watched/`) accepts an optional `watchedAt`, under the same bounds the bulk import already enforces (at most 5 minutes ahead of the server clock, not before 1900). Without it the server keeps stamping the current time.
- A picked day is sent as noon of that day in the device's zone; the entry's `watchedTz` stays the device's zone (from `X-Timezone`), so the watch reads as the picked day everywhere. Today keeps the real time.
- A title marked watched with an earlier date is placed by its date in the watched list straight away, instead of always at the front.
- Out of scope: changing the date of an existing watch, typed phrases ("last friday"), and the bulk Mark watched dialog (selection), which keeps "now".

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `mark-watched`: the dialog sets the watch date; the single add accepts a past date within the bulk bounds.
- `library-filters`: "Newly watched titles appear first" becomes "placed by their watch date" (Today still lands first).

## Impact

- Backend: `WatchedEntrySerializer.watchedAt` becomes a bounded optional input; `watched_views.watched_list` POST stores it (else now). Tests in `backend/userdata/tests/`.
- Frontend: `MarkWatchedModal.tsx` (new field, `WatchDetails.watchedAt`), the callers that pass `WatchDetails` into `addToWatched` (`MediaCard`, `MovieDetails`, `TVShowDetails`, `RecommendationsPage`, `WatchlistPage`), `useWatched.addRaw` (send it, insert by date), `WatchedInput` type.
- No new TMDB request, no migration (the column exists), no new dependency (antd's `DatePicker` and its bundled dayjs).
