## Context

`create_account` (registration-modes, 0.34.0) creates accounts through `RegisterSerializer` and `_email_taken_under_lock`, reading the password from `getpass` or `--password-stdin`. It sends no verification mail. Password reset (`password_reset_request` / `password_reset_confirm`) uses `default_token_generator`, whose hash covers the user's pk, password hash, `last_login` and email address (Django 3.1+, so a link dies once any of them changes), with `PASSWORD_RESET_TIMEOUT = 3600`. `_reset_url(user)` builds the link and `_reset_link_lifetime()` states the timeout. All request-path mail goes through `_mail_in_background`, a daemon thread. Verification (verify-email, 0.35.0) is `Profile.email_verified`, set through `_mark_email_verified` under the user's row lock in `verify_email_confirm`.

## Goals / Non-Goals

**Goals:**
- The owner can create an account without ever choosing or seeing its password.
- An invited user ends up with a verified address without a second mail.
- No new model, migration, endpoint, route or token URL.

**Non-Goals:**
- Invite codes or self-service sign-up on a closed server (dropped in review).
- A longer-lived invite token. The 1-hour reset link plus "Forgot password?" covers a late reader.
- Re-sending an invite from the command: "Forgot password?" already does it.

## Decisions

**Random password through the serializer.** The invite passes `secrets.token_urlsafe(32)` as the password to `RegisterSerializer`, so username, email and validator rules stay exactly the registration path's. The password is usable, which matters: `password_reset_request` skips accounts with an unusable password, so `set_unusable_password()` would leave the invited user unable to ask for a new link. A 43-character random string passes every configured validator (similarity included) in practice. If one ever rejects it the command prints the serializer error like any other, so there is no silent failure.

**Synchronous send from the command.** `_mail_in_background` starts a daemon thread, which dies when `manage.py` exits, usually before SMTP finishes. The command calls `send_mail(..., fail_silently=False)` itself after the account's transaction commits. The message text comes from one helper in `auth_views.py` (`_invite_message(user)`, beside `_reset_url`), so the link format and the lifetime wording live with the reset code. Mail failure: broad `except Exception` with the same comment as `_mail_in_background` (the backend's exception types vary by deploy), then `CommandError` naming only `type(exc).__name__`, because SMTP error text can carry server details and credentials-adjacent data, and it is printed to a terminal and possibly a log.

**Account stays when mail fails.** Rolling back would make the owner retry blind while a partial send may have gone out. The account with an unknown random password is harmless: the user (or owner) gets in through "Forgot password?", which is what the error says.

**No verification mail on invite.** The invite link is the proof of mailbox access (next decision); a second "confirm your address" mail in the same minute would confuse. The command without `--invite` stays as it is today (no verification mail either), unchanged by this change.

**A completed reset verifies the address, for every reset.** The reset token's hash includes the current email, so a successful `check_token` proves the link was received at the address now on file, which is exactly what the confirm link proves. Doing it for every reset (not a special invite token) keeps one code path and also verifies existing users who reset. To follow the "checks the address and sets the flag under the user's row lock" rule, `password_reset_confirm` re-reads the user with `select_for_update()` inside its existing `transaction.atomic()` and re-runs `check_token` on that row before `set_password`. An address change that committed after the first check makes the second fail (refused, flag untouched); one that waits for the lock sees the new password hash and the verified flag, and its own `_mark_email_unverified` then clears the flag, as for any address change. A blank address marks nothing (`_mark_email_verified` is skipped when `user.email` is empty).

Alternative considered: a separate invite token generator with a longer timeout. Rejected: `password_reset_confirm` would have to accept two generators, and the page's link format and redaction already exist only for reset.

## Risks / Trade-offs

- [Invite read after an hour] → the mail says what to do; the reset page's expired message plus "Forgot password?" works because the account has an address and a usable password.
- [Owner's mail backend is the console] → the link is printed to the command's stdout, fine for dev. Production requires an explicit `EMAIL_BACKEND` already.
- [Marking verified on reset changes existing behavior] → only in the safe direction (unverified → verified) and only on proof of mailbox access. Noted in CHANGELOG.
- [Second `check_token` inside the lock] → one extra HMAC; negligible.

## Migration Plan

None: no schema change. Deploy and use the flag.

## Open Questions

None.
