## Context

See proposal.md for motivation. Checked in the code on 2026-12-07:

- An account may have no email. `auth_user.email` has no unique index; uniqueness is enforced at write time under an advisory lock.
- Mail goes out through `_mail_in_background`, after commit, never on the request thread. Links are built from `FRONTEND_URL`.
- Reset links use Django's `default_token_generator`; `/reset-password/…` is blanked in nginx's `redacted` log format (URI and referer maps) and served with `Referrer-Policy: no-referrer` through the `$referrer_policy` map.
- The route guard treats auth-only pages and reset links as public (`isAuthOnlyPath`, `isResetPasswordPath` in `postLoginPath.ts`).
- `UserSerializer` feeds `AuthUser`; `test_e2e_mock_shapes.py` compares mocks and DTOs with it.
- A profile update saves only the fields it edits; `Profile` rows are created lazily with `get_or_create`.

## Goals / Non-Goals

**Goals:** know which addresses are real; let the user fix an unconfirmed one; add no new way to be locked out.

**Non-Goals:** blocking sign-in or any feature on verification, verifying before the account is created, re-verifying on a schedule, changing which address reset mail goes to.

## Decisions

1. **State is one boolean, `Profile.email_verified`**, default false, exposed as `email_verified` on the user. Alternative: a timestamp; nothing needs the time.
2. **The token is a signed, timestamped value** (`django.core.signing` with its own salt) carrying the user id and the address it was sent to, valid for 3 days (`EMAIL_VERIFY_TIMEOUT`). It verifies only while the account's current address still equals that address, compared case-insensitively. So a link for an old address dies when the address changes, with no token table. Alternative: `default_token_generator`; rejected because its hash covers the password and last sign-in, so signing in would kill a verification link.
3. **Confirmation is a POST from a button.** `/verify-email/<token>` renders a page inside `AuthStage`; pressing "Confirm this address" posts the token to `POST /api/auth/verify-email/confirm/`. Mail scanners and link previews fetch URLs, and some would otherwise verify a stranger's typo.
4. **The confirm endpoint needs no sign-in** (`AllowAny`, no authentication classes): people open mail on another device. It has its own anon throttle scope (`verify_email_confirm`, 20/hour). Every failure (bad signature, expired, address changed, account gone) gives the same "invalid or expired" answer. Confirming an already verified address succeeds.
5. **Sending.** Register and an email change queue the mail with `transaction.on_commit`, to the new address. `POST /api/auth/verify-email/send/` (signed in, scope `verify_email_send`, 5/hour per user) sends it again; with no address or an already verified one it answers `400` with a plain reason.
6. **An email change sets `email_verified` false in the same transaction** as the address, including a change to blank. A case-only change of the same address keeps the state.
7. **The page works signed in or out.** `isVerifyEmailPath()` joins the public-path check. After a successful confirm, a signed-in tab whose account is the one verified refreshes its user (`GET /auth/profile/` then `setUserData`), so Edit Profile shows "Verified" without a reload; any other tab state just shows the success screen with a link into the app.
8. **nginx.** `/verify-email/` is added to the URI map, the referer map and `$referrer_policy`, exactly like `/reset-password/`. `test_nginx_conf.py` checks all three.
9. **Edit Profile** shows a small tag after the Email label and, when unverified with an address, a "Send again" link that reports success only after the request resolves and shows the server's reason on a `429`.

## Risks / Trade-offs

- [Registering with someone else's address mails them] → Already possible through password reset; `RegisterThrottle` bounds it, and the mail says to ignore it if unexpected.
- [Existing users see "Unverified"] → It is accurate, blocks nothing, and one click fixes it.
- [A forwarded link verifies for whoever presses the button] → The link proves mailbox access, which is all verification means here.
- [nginx changes can't be run locally] → Static test locally; CI's `docker` job runs the smoke script against the built image.

## Migration Plan

One additive migration (a boolean with a default). Deploy backend and frontend together with the nginx change. Rollback: drop the field and routes; outstanding links then lead to the not-found page.
