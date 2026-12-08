## Context

See proposal.md for motivation. Checked in the code on 2026-12-07:

- `profile` requires `current_password` to change the email, username or password, then queues `_notify_email_changed` (to the old address) and `_notify_username_changed` (to the address on file before the update) with `transaction.on_commit`. Both texts end with "reset your password and contact support right away".
- `password_reset_request` mails every active account on the typed address and skips accounts without a usable password.
- `_revoke_all_refresh_tokens`, `_clear_login_failures`, `_email_taken_under_lock` and `default_token_generator` are all at hand, and tokens are bound to the password hash (`CHECK_REVOKE_TOKEN`), so replacing the password also ends every access token at once.
- An account with no address on file gets no notice today, since there is nowhere to send it.

## Goals / Non-Goals

**Goals:** one link in the notice that locks the intruder out and hands the account back to the mailbox that owned it.

**Non-Goals:** restoring the username, undoing a password change (the reset mail covers it), undoing library changes made by the intruder, notices for accounts with no address, a support channel.

## Decisions

1. **The token is a signed, timestamped value** (`django.core.signing`, own salt) carrying the user id, the old address and a digest of the password hash in force after the notified update. Valid 7 days (`UNDO_CHANGE_TIMEOUT`). Verification recomputes the digest from the stored hash, so the link ends the moment the password changes, including by its own use. No token table. Alternative: store one-time tokens in a model; rejected as more state for the same guarantee.
2. **The digest is taken after the update commits**, inside the `on_commit` callback's inputs, so a notice for an update that also changed the password is bound to the new hash.
3. **The password is replaced by a random usable one**, not made unusable. The reset flow skips accounts without a usable password, which would leave the owner locked out too. Replacing the hash ends every refresh and access token through the existing password claim; `_revoke_all_refresh_tokens` keeps the blacklist consistent.
4. **The reset link is generated in the view and mailed straight to the old address**, not through `password_reset_request`. It must reach the proven mailbox even when the account's stored address ended up blank, and it must be made after the password was replaced, since reset tokens are bound to the hash.
5. **Restoring the address respects uniqueness.** Under the email advisory lock: if no other account holds the old address, it is restored; otherwise the address is cleared. Either way the intruder's address is gone. Alternative: restore regardless and allow a duplicate; rejected because one address per account is a standing rule.
6. **Everything runs in one transaction** with the user row locked (`select_for_update`): verify the digest, restore or clear the address, set the password, revoke tokens, clear the failure count. The mail is queued on commit. Saves use `update_fields`.
7. **The action is a POST from a button** on `/undo-change/<token>`, for the same reason as email verification: scanners fetch links, and this one signs the owner out everywhere.
8. **`POST /api/auth/undo-change/`** takes `{token}`, needs no sign-in, has its own anon scope (`undo_change`, 10/hour) and answers every unusable token with one "invalid or expired" message. Success answers generically and never echoes an address.
9. **The page** renders in `AuthStage`, is public whether or not anyone is signed in, and after success tells the user to look for the reset mail. If the tab was signed in to that account, its next request is refused and the normal forced sign-out follows.
10. **Notice text.** Both notices say what changed and that, if the owner didn't do it, the link secures the account. The username notice keeps naming both usernames.
11. **nginx.** `/undo-change/` joins the URI map, the referer map and `$referrer_policy`.

## Risks / Trade-offs

- [Someone with access to the old mailbox can lock the current owner out and take the account] → That mailbox was the account's recovery address until the change; whoever holds it could already have reset the password before the change. The link expires in 7 days.
- [A legitimate user presses it by mistake] → They receive a reset link at their old address and set a new password; the page says exactly what will happen before the button.
- [The intruder registers the old address on another account to block the restore] → The address is cleared instead and the reset still goes to the old mailbox.
- [The old address was never verified] → Same trust as the notice itself; better once `verify-email` exists.
- [nginx changes can't be run locally] → Static test locally; CI's `docker` job covers the real server.

## Migration Plan

No schema change. Notices sent before deployment carry no link and are unaffected. Rollback removes the view and route; outstanding links then lead to the not-found page.
