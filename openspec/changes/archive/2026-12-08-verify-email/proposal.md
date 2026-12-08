## Why

Nothing checks that an account's email address is real or belongs to the user. A typo sends reset links and change notices to nobody, or to a stranger who can then take the account over through "Forgot password?". The app already sends mail and already handles token links, so a light check is cheap (idea 88), and the mails that later ideas add (the lockout alert, the "this wasn't me" link) are only as good as the address they go to.

## What Changes

- After registering with an email, and after changing the email, the app sends a confirmation link to that address.
- Opening the link shows a page with one button; pressing it marks the address as verified. Nothing happens on merely loading the page, so a mail scanner that fetches links can't verify an address.
- Edit Profile shows "Verified" or "Unverified" beside the email, with "Send again" for an unverified one.
- Verification is soft: an unverified account signs in and works exactly as before. Nothing is blocked.
- Changing the email makes the account unverified again. A link sent to an earlier address stops working.
- Accounts that exist today start unverified and are mailed nothing until they press "Send again".
- The link carries a token, so the confirmation page gets the same treatment as reset links: redacted in nginx access logs and referers, served with `Referrer-Policy: no-referrer`.
- Sending again and confirming each have their own rate limit.

## Capabilities

### New Capabilities

- `email-verification`: confirming that an account's email address reaches its owner.

### Modified Capabilities

None.

## Impact

- Backend: `models.py` (`Profile.email_verified`) with a migration, `auth_views.py` (send on register and email change, two endpoints), `serializers.py` (`UserSerializer.email_verified`, input serializer), `urls.py`, `settings.py` (two throttle rates, link lifetime), tests.
- Frontend: a new `/verify-email/:token` page and route, the route guard's public paths, `ProfileModal.tsx`, `AuthUser` in `src/types/domain.ts`, `userApi.ts`.
- Deploy: `nginx.conf` (three map entries), `test_nginx_conf.py`. Checked for real only by CI's `docker` job.
- E2E: the mock user gains `email_verified` in both suites.
- Needs a working mail backend, like password reset. No new dependency.
