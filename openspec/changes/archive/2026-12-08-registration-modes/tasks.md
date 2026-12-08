## 1. Backend: mode and gate

- [x] 1.1 Add `REGISTRATION` to `settings.py` (case-insensitive `open`/`closed`, blank is `open`, anything else raises `ImproperlyConfigured`) and to `backend/.env.example`
- [x] 1.2 In `register`, answer `403` `{"detail": "Registration is closed on this server."}` before the serializer when the mode is closed
- [x] 1.3 Add `auth_config` (`GET`, `AllowAny`, `authentication_classes([])`, `throttle_classes([])`) answering `{"registration": <mode>}`, routed at `auth/config/`
- [x] 1.4 Tests: open default registers, closed is `403` with no account created and the same answer for a taken username, an unknown value fails settings load (`test_settings_fail_closed.py`), the config answer in both modes, the config view is unthrottled past the anon rate, sign-in still works when closed

## 2. Backend: create_account command

- [x] 2.1 Add `management/commands/create_account.py`: `username`, `--email`, password from a double prompt or `--password-stdin`; validate through `RegisterSerializer` and create inside a transaction with `_email_taken_under_lock`
- [x] 2.2 Tests: creates a sign-in-able account in closed mode, refuses a taken username, a used email and a weak or username-like password with the reason on stderr and a non-zero exit, reads the password from stdin

## 3. Frontend

- [x] 3.1 Add `getPublicConfig()` to `userApi.ts` on `publicApi`, sharing one in-flight request, and a `usePublicConfig()` hook that returns `"open"` until the answer arrives and on failure
- [x] 3.2 `LoginPage.tsx`: hide the "No account? Register" line when closed
- [x] 3.3 `RegisterPage.tsx`: when closed, render a notice and a sign-in link inside `AuthStage` in place of the form; on a submit refused with `403`, show the server's message through `getApiError`
- [x] 3.4 Jest tests for both pages in open, closed and failed-read states

## 4. E2E and verify

- [x] 4.1 Add the `auth/config/` mock (open) to the base routes of `e2e/fixtures.ts` and `e2e/python/conftest.py`, so signed-out pages don't hit the catch-all
- [x] 4.2 Add an `e2e/auth.spec.ts` case for closed mode: no register link on sign-in, the notice on `/register`
- [x] 4.3 Run `npm run typecheck`, `npm run lint`, Jest, the touched e2e specs, backend pytest, `ruff check backend/` and `makemigrations --check --dry-run`
- [x] 4.4 Update `README.md` (closing registration, creating accounts), `docs/ARCHITECTURE.md`, `CLAUDE.md`, `CHANGELOG.md` and mark idea 42 step 1 in `ideas.md`
