## 1. Backend: lockout mail

- [x] 1.1 Make the `LoginFailure` upsert return the new count (`RETURNING count`) and change `_record_login_failure` to take the username (it derives the key), updating its three callers (login, profile, delete account)
- [x] 1.2 When the returned count equals `LOGIN_FAILURE_LIMIT`, look up the active account with that exact username and a non-blank email, and send the lockout mail through `_mail_in_background` (username, "up to an hour", `FRONTEND_URL/forgot-password`)
- [x] 1.3 Add `CORS_EXPOSE_HEADERS = ("retry-after",)` in `settings.py`
- [x] 1.4 Tests in `test_account_security.py`: one mail at the limit, none after it, a new one in a new window, none for an unknown username or an account without an address, the same response in each case, a raising mail backend doesn't change the response, and the limit reached through a profile update's `current_password` mails too

## 2. Frontend: wait and way out

- [x] 2.1 Add `formatWait(seconds)` in `src/utils/` (whole minutes rounded up as "N min", seconds under one minute) and a parser for `Retry-After` that returns null for a missing, non-numeric or non-positive value, with unit tests
- [x] 2.2 In `LoginPage.tsx`, on a `429` with a usable wait, store the end time and render an antd `Alert` above the form with the wait; re-render every 30 s, and remove it when the time passes or the username field changes. Keep the existing toast text when there is no usable wait
- [x] 2.3 Show the reset sentence and a `<Link to="/forgot-password">` in the notice only when the wait is over 60 s. Sign In stays enabled
- [x] 2.4 Jest tests for the page: 2580 s shows "43 min" and the link, 40 s shows seconds and no link, no header shows the old message, the countdown updates with fake timers, editing the username removes the notice

## 3. Verify

- [x] 3.1 Add an `e2e/auth.spec.ts` case that mocks a `429` with `Retry-After` and checks the notice, the link and an enabled Sign In at phone and desktop widths
- [x] 3.2 Run `npm run typecheck`, `npm run lint`, Jest, the touched e2e spec, backend pytest, `ruff check backend/` and `makemigrations --check --dry-run`
- [x] 3.3 Update `CLAUDE.md` (Failed-login UX bullet), `docs/ARCHITECTURE.md`, `CHANGELOG.md` and mark ideas 79 and 101 in `ideas.md`
