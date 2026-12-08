## Why

A username locked by 20 failed passwords stays locked for up to an hour, but the sign-in page answers every `429` with "wait a moment", and the owner hears nothing unless they try to sign in themselves. The server already sends the wait (`Retry-After`) and a password reset already lifts the lock, so both gaps are cheap to close (ideas 79 and 101).

## What Changes

- The sign-in page reads the `429`'s `Retry-After` and shows how long to wait ("Try again in 43 min"), in a notice that stays on the page and counts down by the minute.
- When the wait is longer than a minute (the per-username lock, not the short per-IP limit), the notice also says that resetting the password lets the owner in straight away, with a link to "Forgot password?".
- Sign In stays enabled: the lock is per username and the user may have typed the wrong one. Editing the username removes the notice.
- A `429` without a usable `Retry-After` keeps today's message.
- When a username reaches the failure limit, the account's owner gets one mail per window saying so, with the address of the reset page. It is sent on the failure that reaches the limit, in the background, and the response is the same whether or not the account exists or has an address.
- `Retry-After` is added to the CORS exposed headers, for setups that point the frontend at another origin.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `login-page`: the rate-limited message now states the wait and, for a long wait, the way out.
- `account-security`: the owner is told by mail when their username reaches the failure limit.

## Impact

- Frontend: `src/pages/LoginPage.tsx`, a new wait-formatting helper in `src/utils/`, Jest and `e2e/auth.spec.ts`.
- Backend: `auth_views.py` (`_record_login_failure` returns the new count; a lockout mail through `_mail_in_background`), `settings.py` (`CORS_EXPOSE_HEADERS`), tests in `test_account_security.py`.
- No migration, no new endpoint, no new dependency. The mail needs a working mail backend, like the reset mail.
