## 1. Backend: named sessions

- [x] 1.1 Add `device_label(user_agent)` (fixed browser and system names, matched in the order in design.md decision 3; blank or unknown input gives the generic names) with table-driven tests for common desktop and mobile user agents
- [x] 1.2 Change `_tokens_for_user` to take the request and stamp `sid`, `dev` and `sat`; in the profile password change, copy the three from `request.auth` instead of making new ones; update login and register
- [x] 1.3 Add the `EndedSession` model (`user`, unique `sid`, `expires_at`) and generate the migration with the project's Django interpreter

## 2. Backend: refresh checks

- [x] 2.1 In `SafeTokenRefreshSerializer`, give a token without `sid` its claims (label from the refreshing request, same `jti`) before delegating
- [x] 2.2 Reject a token whose `sid` is ended before rotation, and re-check after rotation: when ended meanwhile, blacklist the token just issued and raise `InvalidToken`
- [x] 2.3 Tests in `test_session_revocation.py`: claims survive rotation and a password change, an ended session's refresh is rejected, the race (ended between validation and recording) leaves no usable token, an old token gains claims and stays signed in, the password-claim checks still pass

## 3. Backend: endpoints

- [x] 3.1 `GET auth/sessions/`: decode the user's unexpired, non-blacklisted rows, answer `{"sessions": [...]}` with `id`, `device`, `signedInAt`, `lastActiveAt`, `current`, current first
- [x] 3.2 `DELETE auth/sessions/<sid>/`: `400` for the caller's own, `404` when no unexpired row of the caller carries it; write `EndedSession` first (pruning expired rows), then blacklist that session's live rows
- [x] 3.3 `POST auth/sessions/end-others/`: collect session ids from every unexpired row (blacklisted included), record all but the caller's as ended, blacklist every live row outside the caller's session, answer the count
- [x] 3.4 Tests: listing for two devices, after logout, across accounts; ending one, own, another account's; end-others with labelled and unlabelled rows and with a session mid-rotation; unauthenticated requests refused

## 4. Frontend

- [x] 4.1 Add `SessionDTO` to `src/types/domain.ts` and `getSessions`, `endSession`, `endOtherSessions` to `userApi.ts`
- [x] 4.2 Load the `frontend-design` skill, then add a Devices tab to `ProfileModal.tsx`: fetched on first open, loading state, `LoadError` with retry, rows with label, dates through `formatDateDMY`, "This device" tag, `ConfirmIconButton` per other session, "Sign out all other devices" with a confirm, and the up-to-an-hour note
- [x] 4.3 Hold the dialog busy during a sign-out, reload the list after, toast success only after the await, drop results after a sign-out of this tab (session generation)
- [x] 4.4 Check the four tabs at 320 px and that the dialog body doesn't overflow
- [x] 4.5 Jest tests: list render, current marked, end one, end others, load error with retry, write error

## 5. Verify

- [x] 5.1 Add e2e coverage (Python profile test or a TS spec) with mocked sessions: the tab lists devices and a confirmed sign-out reloads the list; mocks use the API's field names
- [x] 5.2 Run `npm run typecheck`, `npm run lint`, Jest, the touched e2e, backend pytest, `ruff check backend/` and `makemigrations --check --dry-run`
- [x] 5.3 Update `README.md`, `docs/ARCHITECTURE.md`, `CLAUDE.md` (token issue goes through the request-aware helper), `CHANGELOG.md` and mark idea 77 in `ideas.md`
