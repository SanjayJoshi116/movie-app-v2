## Why

On a closed server (`REGISTRATION=closed`) accounts come only from `manage.py create_account`, which makes the owner choose the new user's password and pass it on by some other channel. The owner then knows a friend's password, and the friend has to remember to change it. Idea 42 step 2 first proposed invite codes for this, but that adds a model, a public form field and a guessable code to throttle; a mailed "set your password" link closes the same gap with no new web surface.

## What Changes

- `create_account <name> --email <addr> --invite`: creates the account through the same serializer and locked email check, with a random password nobody sees, then mails the address a "set your password" message carrying the existing password-reset link.
- `--invite` requires `--email` and can't be combined with `--password-stdin`; it never prompts for a password.
- The mail is sent synchronously by the command (a background mail thread would die when the command exits). If sending fails, the account stays created, the command exits with an error that names the exception type and tells the owner the user can use "Forgot password?" with that address.
- The mail states the link's lifetime from `PASSWORD_RESET_TIMEOUT` and says what to do once it has expired ("Forgot password?" on the sign-in page with this address).
- A completed password reset marks the account's current address verified: Django's reset token covers the address, so using it proves the same mailbox access as the confirm link. This applies to every reset, not only invites, and is what verifies an invited user's address.
- No new model, migration, endpoint, route or token URL.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `registration-modes`: the owner can invite a user by mail instead of choosing their password.
- `email-verification`: a completed password reset verifies the account's current address.

## Impact

- `backend/userdata/management/commands/create_account.py` (new flag, synchronous mail).
- `backend/userdata/auth_views.py`: a shared builder for the invite message beside `_reset_url`; `password_reset_confirm` sets the verified flag under the user's row lock.
- Tests: `test_create_account.py`, `test_verify_email.py` (or the reset tests).
- Docs: README (closed-mode accounts), CLAUDE.md's registration-mode bullet, CHANGELOG, ideas.md (42 step 2 to Done).
