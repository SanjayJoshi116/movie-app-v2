## 1. Backend

- [x] 1.1 `library_views.py`: pull the per-title update out of `library_snapshot`; `library_snapshot_bulk` (at most 50 items, one transaction) and its serializer and URL
- [x] 1.2 `watched_views.py`: `watched_pin_zone` (400 without a usable zone, one update of blank rows, `{updated}`) and its URL

## 2. Frontend

- [x] 2.1 `userApi.ts`: both calls; `crossTabSync.collectionsForWrite` gains `/library/snapshot/bulk/`
- [x] 2.2 `lookupImportPosters` also returns the number of failed lookups
- [x] 2.3 `LibraryRepair.tsx`: counts from loaded collections, poster run with progress and report, zone pin with a confirmation naming the zone; load `frontend-design` first
- [x] 2.4 Mount it in `ProfileModal`'s Data & TMDB tab with the busy guard; check the tab at 360 px

## 3. Tests

- [x] 3.1 Backend: bulk updates only the user's rows and only the sent fields, over 50 refused, bad item refused, no refresh; pin changes blank rows only, keeps `watched_at`, 400 for a missing or unknown zone, another user untouched
- [x] 3.2 Backend: a pinned watch's day on another device equals its day on the pinning device before the pin
- [x] 3.3 Jest: section absent when nothing is wrong or a collection hasn't loaded, title counted once, report wording (found, none on TMDB, failed), silent on session end, dialog can't close while running
- [x] 3.4 `dialogsAxe.test.tsx` covers the section; e2e mocks for both paths where a spec reaches them

## 4. Docs and checks

- [x] 4.1 `CLAUDE.md` (Library snapshots, Whose day is it), `CLAUDE_HISTORY.md`, `README.md` features, `CHANGELOG.md`, `ideas.md` 15
- [x] 4.2 Changed tests, `ruff check backend/`, `npm run typecheck`, `npm run lint`
