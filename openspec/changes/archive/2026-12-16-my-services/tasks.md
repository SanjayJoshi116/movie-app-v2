## 1. Server

- [x] 1.1 `StreamingService` model (user, provider id, name, logo path, added at) with constraints, a migration and a `library_limits` entry of 50
- [x] 1.2 `GET`/`POST /api/my-services/` and `DELETE /api/my-services/<provider_id>/` (each change answers the whole list) and `POST /api/my-services/bulk/`, with serializers
- [x] 1.3 Join the library clear and its counts

## 2. Collection in the app

- [x] 2.1 API functions, a lazy provider with `useMyServices()`, sign-out reset, cross-tab sync (`collectionsForWrite`, `CrossTabSync`, quiet reload)
- [x] 2.2 Backup file with its import, `AccountSnapshot`, `diffBackup`, `pickedContents`, restore summary; Danger Zone and clear texts
- [x] 2.3 Picker beside the region in Edit Profile: merged movie and TV lists, known stores left out (check each id against live TMDB), "Not offered in <region>" mark, load error with Retry (load the `frontend-design` skill first)

## 3. Uses

- [x] 3.1 `TMDBProviderRegion` gains `free` and `ads`; `WatchProviders` gets the Free heading and puts marked services first
- [x] 3.2 `MarkWatchedModal` platform order
- [x] 3.3 "On my services" in `FilterValues`, `FilterPanel`, `hasActiveFilters` and `filtersToTMDBParams`; the grid waits for the services, follows changes, shows their load error

## 4. Tests

- [x] 4.1 Backend: add and remove, another device's services kept, limit, bulk restore, clear, other users' rows untouched
- [x] 4.2 Frontend: picker, provider, backup round trip and diff, Where to Watch order and Free heading, platform order, filter params, inactive/waiting/failed states
- [x] 4.3 e2e mocks in the shared fixtures, `test_e2e_mock_shapes.py`, axe coverage of the profile tab
- [x] 4.4 Live TMDB checks: both provider lists, and a discover request with two services whose first titles stream on one of them

## 5. Docs and checks

- [x] 5.1 `CHANGELOG.md`, `README.md`, `docs/ARCHITECTURE.md` (why stores are left out), `CLAUDE.md`, `CLAUDE_HISTORY.md`, `ideas.md`
- [x] 5.2 Changed tests, `npm run typecheck`, `npm run lint`, `ruff check backend/`, `makemigrations --check --dry-run`, the live check
