## Why

A user can't see where their account is signed in, and the only way to cut off a lost phone or a shared computer is to change the password. The server already records every refresh token it issues, so the list of live sessions exists; it only lacks a name per session and a way to end one (idea 77).

## What Changes

- Each sign-in (and registration) starts a named session: the tokens carry a session id, a coarse device label made from the browser's user agent ("Chrome on Windows", no IP address, no raw user agent) and the sign-in time. Token rotation keeps them.
- New endpoints list the account's live sessions (device, signed in, last active, which one is this device), end one other session, and end all others.
- Edit Profile gets a Devices tab showing that list with "Sign out" per device and "Sign out all other devices".
- An ended session is refused at its next token refresh, at most 60 minutes later (the access token's lifetime), the same delay as after a password change today. The UI says so.
- A refresh that is in flight while its session is being ended does not survive it.
- Sessions from before this change have no label. They show as "Unknown device", gain a label at their next refresh, and until then can be ended only with "Sign out all other devices".
- Not included: an email on a sign-in from a new device (dropped in review; it needs verified addresses and would mostly fire on cleared browsers).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `auth-session`: sessions are named, listed and can be ended individually or all at once.

## Impact

- Backend: `auth_views.py` (token issue, refresh serializer, three views), `urls.py`, a new `EndedSession` model with a migration, a small user-agent labeller, tests.
- Frontend: `ProfileModal.tsx` (new tab), `userApi.ts`, `src/types/domain.ts`, Jest, e2e.
- Tokens grow by three short claims. No new dependency (no user-agent library).
