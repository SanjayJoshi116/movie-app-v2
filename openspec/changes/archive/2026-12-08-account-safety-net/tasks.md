## 1. Backend: clear the library

- [x] 1.1 Add `clear_library` to `auth_views.py` (`POST`, `IsAuthenticated`): `PasswordInputSerializer`, the per-username limit checked first, `check_password`, a wrong password recorded, as `delete_account` does
- [x] 1.2 Inside one `transaction.atomic()`, delete the user's watched entries (`_raw_delete`), watchlist, ratings, list items then lists, followed people and episode progress, collect the counts, and call `schedule_refresh` once if anything was removed
- [x] 1.3 Route it at `auth/clear-library/` in `urls.py` and answer `{watched, watchlist, ratings, lists, listItems, followed, episodeProgress}`
- [x] 1.4 Tests: all six emptied with counts, another user's rows untouched, account/profile/TMDB profile/tokens kept, wrong and missing password refused and counted, `429` with `Retry-After` at the limit, a forced error midway rolls everything back, one refresh scheduled for many rows, zero counts for an empty library, a JSON array body is a `400`, and a pin that nothing but list items references the raw-deleted models

## 2. Frontend: Danger Zone

- [x] 2.1 Load the `frontend-design` skill, then lay out the Danger Zone as a backup button, a "Clear my library" block and a "Delete account" block, each destructive block with its own password field
- [x] 2.2 Add "Download a backup first" on `handleExportAll`, and show the `exportBlocked` alert with Retry in this tab as on the Data tab
- [x] 2.3 Add `clearLibrary(password)` to `userApi.ts` and the handler: held busy, session generation captured, success toast with the counts, password cleared on failure, `getApiError` for the message
- [x] 2.4 After success reload the watchlist, watched, ratings and lists contexts and call the followed-people context's `reload()` (read through `useContext(FollowedPeopleContext)` so the lazy fetch isn't started)
- [x] 2.5 Confirm with a `Popconfirm` that names what is removed, what stays, that it can't be undone and that TMDB keeps ratings already sent
- [x] 2.6 Jest tests: backup button exports, blocked export names the part, clear success reloads each context, clear failure keeps the dialog and clears the password, dialog not closable while the clear runs

## 3. Verify

- [x] 3.1 Extend `e2e/python/test_profile.py`: backup offered in the Danger Zone, a clear with a mocked success shows empty states, a mocked `400` shows the error
- [x] 3.2 Run `npm run typecheck`, `npm run lint`, Jest, the touched e2e, backend pytest, `ruff check backend/` and `makemigrations --check --dry-run`
- [x] 3.3 Update `README.md`, `docs/ARCHITECTURE.md`, `CLAUDE.md`, `CHANGELOG.md` and mark ideas 82 and 100 in `ideas.md`
