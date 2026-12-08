## 1. Backend

- [x] 1.1 Add `needs_reconnect = BooleanField(default=False)` to `TMDBProfile` and generate the migration with the project's Django interpreter
- [x] 1.2 Add `tmdb_client.is_session_rejected(exc)`: an `HTTPError` with status `401` whose JSON body is an object with `status_code == 3`; false for anything else, including an unparseable body
- [x] 1.3 In `_sync_to_tmdb`, skip the call when the profile is marked; on a session-rejected error, mark the profile on the request thread only if the stored session is still the one the call used (row read under `select_for_update`, then an `update_fields` save)
- [x] 1.4 `tmdb_auth_status` answers `{"connected", "needsReconnect"}`; `tmdb_create_session` clears the mark in the save that stores the session; `tmdb_disconnect` clears it with the session
- [x] 1.5 Tests (`test_tmdb_auth.py`, `test_ratings.py`): code 3 marks and keeps the session, code 7 / `500` / timeout / non-JSON `401` don't mark, a marked profile makes no TMDB call on create, re-rate and delete, a late refusal for an old session doesn't mark the new one, connect and disconnect clear the mark, the status shape
- [x] 1.6 Live checks in `test_tmdb_live.py`: a rating write with a made-up session answers `401` with `status_code` 3, and the same call with a made-up key answers `401` with `status_code` 7, neither printing the real key

## 2. Frontend

- [x] 2.1 Extend the status type in `userApi.ts` with `needsReconnect` and keep it in `ProfileModal` state beside `tmdbConnected`
- [x] 2.2 Load the `frontend-design` skill, then render the marked state: warning tag, one explaining sentence, "Reconnect TMDB" on `handleConnectTMDB`, Disconnect
- [x] 2.3 Jest tests: marked, healthy, not connected and failed-check states

## 3. Verify

- [x] 3.1 Update the TMDB status mocks in `e2e/fixtures.ts` and `e2e/python/conftest.py` to the new shape, and add a Python profile test for the marked state
- [x] 3.2 Run `npm run typecheck`, `npm run lint`, Jest, the touched e2e, backend pytest, `RUN_LIVE_TMDB=1 pytest -m live_tmdb`, `ruff check backend/` and `makemigrations --check --dry-run`
- [x] 3.3 Update `CLAUDE.md`, `docs/ARCHITECTURE.md`, `CHANGELOG.md` and mark idea 81 in `ideas.md`
