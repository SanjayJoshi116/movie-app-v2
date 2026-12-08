## Why

Changing an account's email or username needs the current password, so a change notice the owner didn't cause means someone else knows that password. The notice then tells the owner to "reset your password and contact support". There is no support, and after an email change the reset link goes to the new address, the attacker's. The owner is told about the takeover and given nothing that works (idea 78).

## What Changes

- The email-change and username-change notices carry a "This wasn't me" link, valid for 7 days, and their text no longer mentions support.
- Opening the link shows a page that explains what will happen, with one button. Pressing it:
  - puts the account's email back to the address the notice was sent to,
  - replaces the password with a random one nobody knows,
  - ends every session,
  - clears the username's failed-attempt count,
  - and mails a password-reset link to that address.
- The link works once: it is tied to the password in force when the notice was sent, so using it, or any later password change, ends it.
- If the old address has meanwhile been taken by another account, the account's email is cleared instead, and the reset link is still mailed to the old address.
- A username is not changed back; the reset mail names the current username.
- The page's address carries a token, so it is redacted in nginx access logs and referers and served with `Referrer-Policy: no-referrer`, like reset links.
- The endpoint is rate limited on its own scope and gives one answer for every unusable link.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `account-security`: change notices carry a working way for the owner to take the account back.

## Impact

- Backend: `auth_views.py` (notice text, token helpers, new view), `serializers.py` (input serializer), `urls.py`, `settings.py` (throttle rate, link lifetime), tests.
- Frontend: a new `/undo-change/:token` page and route, the route guard's public paths, `userApi.ts`.
- Deploy: `nginx.conf` (three map entries), `test_nginx_conf.py`; checked for real only by CI's `docker` job.
- No migration, no new dependency. Needs a working mail backend. Best built after `verify-email`, whose public token page it mirrors; when that change is in, a restored address is marked verified.
