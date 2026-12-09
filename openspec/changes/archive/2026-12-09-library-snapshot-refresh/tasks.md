## 1. Backend

- [x] 1.1 Add `LibrarySnapshotSerializer` (MediaIdentityMixin, title ≤500 allow blank, posterPath ≤500 nullable, voteAverage FiniteFloatField 0–10 nullable)
- [x] 1.2 Add `library_snapshot` view (`POST /api/library/snapshot/`, IsAuthenticated): in one transaction, `.update()` the user's watchlist, watched, list items (`user_list__user`) and rating title rows for the title, each filtered to rows that differ under the "only if better" rules; answer `{updated}`
- [x] 1.3 Wire the URL in `urls.py`
- [x] 1.4 Tests: each collection updated; other users untouched; blank poster/title never erase; score rule (0 → value, <0.1 ignored, ≥0.1 applied); timestamps/runtime/platform/review unchanged; no `schedule_refresh`; 400 on bad id/type/NaN/over-length

## 2. Frontend

- [x] 2.1 `src/utils/librarySnapshot.ts`: `snapshotUpdate(storedCopies, loaded)` returning the fields to send or `null`, plus unit tests for every rule
- [x] 2.2 `refreshSnapshot()` in `src/api/userApi.ts`
- [x] 2.3 `applySnapshot(id, type, fields)` in `useWatchlist`, `useWatched`, `useLists` (every list holding the title), `useRatings` (title only), through each hook's setter wrapper and session check; expose through the existing contexts
- [x] 2.4 Movie and TV detail pages: after details settle, gather stored copies, send once per loaded id (ref-guarded for StrictMode), apply locally on success, stay silent on failure
- [x] 2.5 Jest tests for the detail-page trigger (stale → one call, fresh → none, not in library → none, failure → no toast)

## 3. e2e and docs

- [x] 3.1 Mock the snapshot endpoint in the detail-page specs that open a library title; add one TS e2e check that a stale watchlist poster appears after visiting the title
- [x] 3.2 Add `LibrarySnapshot` request fields to the DTO checks if the mock-shape test needs them
- [x] 3.3 CLAUDE.md: one line under library conventions (snapshots refresh on detail visit through `refreshSnapshot`, never a per-collection PATCH); ideas.md 122 step 1 status
- [x] 3.4 Run typecheck, lint, Jest (changed test files), backend pytest + ruff
- [x] 3.5 Touched e2e specs: run by CI, not locally
