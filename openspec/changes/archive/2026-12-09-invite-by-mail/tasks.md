## 1. Reset verifies the address

- [x] 1.1 In `password_reset_confirm`, re-read the user with `select_for_update()` inside the existing `transaction.atomic()`, re-run `default_token_generator.check_token` on the locked row (refuse with the existing expired message if it now fails), then after `set_password` call `_mark_email_verified(user)` when `user.email` is non-blank
- [x] 1.2 Tests: reset marks an unverified address verified; reset on an account with a blank address leaves it unverified; an address change after the link was mailed makes the reset fail and the flag stay false; a reset refused for a bad token or a rejected password leaves the flag unchanged

## 2. Invite option on create_account

- [x] 2.1 Add `_invite_message(user)` in `auth_views.py` beside `_reset_url`: greeting by username, "an account was created for you on CINE DB", the `_reset_url(user)` link, "This link works for {_reset_link_lifetime()}", and "After that, use 'Forgot password?' on {FRONTEND_URL}/login with this address"
- [x] 2.2 Add `--invite` to `create_account`: error without `--email`, error with `--password-stdin`, no prompt; generate `secrets.token_urlsafe(32)` and pass it through `RegisterSerializer` and the locked email check as today
- [x] 2.3 After the transaction commits, send the invite with `send_mail(..., fail_silently=False)` synchronously; on any exception (broad, commented like `_mail_in_background`) raise `CommandError` saying the account was created, naming only the exception type, and pointing to "Forgot password?" with the address; on success print that the invite was sent to the address
- [x] 2.4 Update the command's module docstring and `help` with the invite usage
- [x] 2.5 Tests (`test_create_account.py`, locmem mail backend): invite creates the account with a usable password and sends one mail to the address whose link passes `check_token`; nothing prompted (patch `getpass` to fail if called); `--invite` without `--email` and with `--password-stdin` create nothing; taken username/address sends no mail; a backend that raises leaves the account and raises `CommandError` without the exception message; following the link through `password_reset_confirm` lets the user sign in and marks the address verified

## 3. Docs and checks

- [x] 3.1 README: closed-mode accounts section gains the `--invite` usage; CLAUDE.md's registration-mode bullet mentions `--invite` (synchronous mail, random usable password) and the email-verification bullet that a completed reset verifies the address
- [x] 3.2 CHANGELOG `[Unreleased]` entry; ideas.md: move 42 step 2 to Done
- [x] 3.3 Run `ruff check backend/`, `makemigrations --check --dry-run` (expect no changes) and the backend pytest suite with `DEBUG=True`
