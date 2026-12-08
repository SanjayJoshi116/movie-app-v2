## Why

Anyone who can reach the server can create an account; only `RegisterThrottle` stands in the way. On an instance exposed to the internet, every stranger's account spends the owner's TMDB quota and database. A self-hoster needs a way to close the door without rebuilding the image (idea 42, step 1).

## What Changes

- A `REGISTRATION` setting with two values: `open` (the default, today's behavior) and `closed`. Any other value stops startup.
- When closed, the register endpoint refuses every request with `403` and a plain message, before looking at the body.
- A small public endpoint, `GET /api/auth/config/`, answers `{"registration": "open" | "closed"}`. The sign-in page reads it at run time and hides "No account? Register" when closed; the register page shows a "registration is closed" notice with a link to sign in, in place of its form.
- A `create_account` management command creates an ordinary account under the same username, email and password rules as registration, in either mode. This is how the owner adds people to a closed instance.
- If the config can't be read, the pages behave as open; the server still refuses.

Invite codes (step 2 of the idea) are not part of this change. Nothing here needs them, and they can be added as a third mode later.

## Capabilities

### New Capabilities

- `registration-modes`: who may create an account, and how the app tells signed-out visitors.

### Modified Capabilities

None.

## Impact

- Backend: `settings.py` (`REGISTRATION`), `backend/.env.example`, `auth_views.py` (register gate, config view), `urls.py`, a new `management/commands/create_account.py`, tests.
- Frontend: a small config reader, `LoginPage.tsx`, `RegisterPage.tsx`, `userApi.ts`.
- E2E: the config call is made by signed-out pages, so both suites' base mocks gain it.
- Docs: README (deploy), `docs/ARCHITECTURE.md`, `CLAUDE.md`. No migration, no new dependency.
