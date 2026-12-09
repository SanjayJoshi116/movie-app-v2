## Why

A long watchlist has no top: every sort is by date, title or TMDB score, so "what I want to watch next" sinks among hundreds of titles. Pinning a handful is cheaper than full ranking (idea 16) and works on the watchlist itself, which is not a list (ideas.md 119). It also feeds the "top of the watchlist" strip of a personal home (idea 197).

## What Changes

- A pin button on each Watchlist card ("Pin: <title>" / "Unpin: <title>").
- The Watchlist page shows a **Pinned** band above the grid: pinned titles that pass the current search and filters, most recently pinned first. The paginated grid below shows the rest under the chosen sort.
- At most 50 pinned titles per user; pinning a 51st is refused with a message naming the limit.
- New stored field `WatchlistEntry.pinned_at` (null = not pinned), set through the existing `PATCH /api/watchlist/<id>/` with `{"pinned": true|false}`; the entry's answer carries `pinnedAt`.
- Pins survive the round trip: the watchlist CSV export and the backup's `watchlist.csv` gain a `pinned_at` column, and both imports read it back (bulk endpoint accepts `pinnedAt`; restores stay create-only and older files without the column still import). The bulk import never pins past the 50-pin limit; extra pins arrive unpinned and are reported.
- Removing a title from the watchlist drops its pin with the row.

## Capabilities

### New Capabilities
- `watchlist-pins`: pinning watchlist titles, the Pinned band and the pin limit.

### Modified Capabilities
- `data-backup`: watchlist rows in exports and backups carry their pin time, and imports restore it.

## Impact

- Backend: migration adding `pinned_at` (nullable `DateTimeField`) to `WatchlistEntry`; `WatchlistEntrySerializer` (`pinned` write-only, `pinnedAt` read-only), `BulkWatchlistEntrySerializer` (`pinnedAt` past timestamp, watchlist only, not list items), pin limit in `library_limits.LIMITS` (`watchlist_pins: 50`) checked under its lock; tests.
- Frontend: `WatchlistEntry`/DTO types (`pinnedAt`), `useWatchlist.setPinned` through the per-item inflight slot, `WatchlistPage.tsx` (band + pin buttons), `LibraryItemCard` actions, `backup.ts` and `WatchlistPage` export columns, `csvParse.ts` (`pinned_at` through `normalizeWatchedAt`'s checks), `test_e2e_mock_shapes` DTO sync.
- e2e mocks: watchlist records gain `pinnedAt` (null).
