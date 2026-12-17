## 1. Data

- [x] 1.1 Add `HiddenSuggestion` (user, person_id > 0, name ≤ 500 with the title check, hidden_at default now; unique user+person_id; index user, -hidden_at, -id) and migration `0049_hidden_suggestions`; `makemigrations --check` clean
- [x] 1.2 Keep `profile_path` (string or null) in each `top_cast` entry in `tmdb_client.get_details_with_cast`; readers tolerate entries without it; extend its test and the live TMDB check
- [x] 1.3 Add `hidden_people: 1,000` to `library_limits.LIMITS`

## 2. Backend endpoints

- [x] 2.1 `GET /api/follow-suggestions/`: count person ids over `top_cast` of the user's watched titles' cache rows (one query, `Exists` on `WatchedEntry`), exclude followed and hidden people, keep ≥ 3 titles, top 20 by count then name, newest non-null photo path; own `UserRateThrottle` scope and rate in `settings.py`
- [x] 2.2 Hidden suggestions: `GET` (paginated, newest first, `-id` tiebreak), `POST` through `library_limits.get_or_create()`, `DELETE <person_id>/`, `POST bulk/` through `bulk_import(limit=…)`; serializers restate bounds
- [x] 2.3 Clear library and account deletion remove hidden suggestions
- [x] 2.4 pytest: counting (once per title, watched only, threshold, cap, ties), exclusions, other users' data unreachable, limits, bulk restore keeps `hidden_at`, clear; add the DTOs to `test_e2e_mock_shapes.py`

## 3. Frontend

- [x] 3.1 `userApi.ts`: suggestion and hidden-suggestion calls and DTOs
- [x] 3.2 `useHiddenSuggestions`, page-local like `useDismissedRecommendations` (silent reload once loaded, inflight dedupe), joined to `collectionsForWrite` and `CrossTabSync`
- [x] 3.3 `FollowSuggestions` section on `FollowingPage` (above follows, and in the empty state): loading, `LoadError` with Retry, hidden when empty; `PersonCard`s with "In N films you've watched"; Follow with the acting scope through `useFollowedPeople()`; "Not interested" with `showUndo`; reload on follow or hidden changes, superseded answers dropped
- [x] 3.4 Hidden people list with Restore, beside `MutedTitlesSection`
- [x] 3.5 Danger Zone text names hidden suggestions
- [x] 3.6 Jest: section states, follow success and failure, hide with Undo, restore, no section under 3 titles

## 4. Backup

- [x] 4.1 Export `hidden_people.csv` (`person_id,name,hidden_at`) through `buildCSVString`; import it with the `csvParse.ts` helpers and a property in `csvProperties.test.ts`
- [x] 4.2 `AccountSnapshot`, `diffBackup` and `pickedContents` count hidden people; an older backup restores unchanged

## 5. Checks and docs

- [x] 5.1 e2e: mocks for the new endpoints in `mockAppApi` / `mock_base_django_routes`; the Following page in `e2e/axe.spec.ts` with suggestions filled
- [x] 5.2 typecheck, lint, ruff, `makemigrations --check --dry-run`, the changed tests
- [x] 5.3 README (feature, endpoints, files), `features.txt`, `CLAUDE.md` rule if one emerges, `ideas.md` 22 to Done on archive
