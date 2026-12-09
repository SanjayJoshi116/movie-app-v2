## 1. Backend

- [x] 1.1 Add `pinned_at` to `WatchlistEntry`; generate the migration with the project interpreter; `makemigrations --check` clean
- [x] 1.2 `LIMITS["watchlist_pins"] = (50, ...)`; serializer `pinned` (write-only) + `pinnedAt` (read-only) with the limit check under its lock, `update_fields` save
- [x] 1.3 Watchlist-only bulk entry serializer with `pinnedAt`; `bulk_watchlist` builds `pinned_at` and unpins beyond room after insert, reporting `pinsDropped`
- [x] 1.4 Tests: pin/unpin, repin keeps time, 50 limit (incl. race under lock), unpin always allowed, bulk round trip, bulk limit, other users isolated, clear removes pins

## 2. Frontend

- [x] 2.1 Types/DTO `pinnedAt`; `useWatchlist` maps it and adds `setPinned` via the inflight slot
- [x] 2.2 WatchlistPage: pin buttons named for the title, Pinned band (filtered, pin order), grid on the rest with existing pagination/clamp
- [x] 2.3 Export and backup `pinned_at` column; `csvParse` reads it with the real-moment/future rules; bulk result handles `pinsDropped`; summary line via `notAddedParts()`
- [x] 2.4 Jest: band split, pin flow, CSV round trip, older file without column

## 3. e2e and docs

- [x] 3.1 Add `pinnedAt: null` to watchlist mocks (TS + Python); `test_e2e_mock_shapes` passes
- [x] 3.2 TS e2e: pin a title, it shows in the band across sorts
- [x] 3.3 CLAUDE.md: library limits list gains 50 pins; data-backup note on `pinned_at`; ideas.md 119 status
- [x] 3.4 Run typecheck, lint, Jest (changed test files), backend pytest + ruff + makemigrations check
- [x] 3.5 Touched e2e specs: run by CI, not locally
