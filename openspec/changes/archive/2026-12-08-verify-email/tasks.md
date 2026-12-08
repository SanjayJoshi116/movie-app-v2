## 1. Backend: state and token

- [x] 1.1 Add `email_verified = BooleanField(default=False)` to `Profile`, generate the migration, and expose `email_verified` on `UserSerializer` (false when no profile row exists)
- [x] 1.2 Add `EMAIL_VERIFY_TIMEOUT` (3 days) to `settings.py` and token helpers in `auth_views.py`: sign `{user id, address}` with a dedicated salt; verify signature, age, account and that the account's current address still matches (case-insensitive)
- [x] 1.3 Add `_send_verification(user)`: builds `FRONTEND_URL/verify-email/<token>` and sends through `_mail_in_background` (states the lifetime, says to ignore it if unexpected)

## 2. Backend: sending and confirming

- [x] 2.1 `register`: queue the mail with `transaction.on_commit` when an address was given
- [x] 2.2 `profile`: when the address changes to a different one (not case-only), set `email_verified` false in the same transaction with an `update_fields` save of the profile row, and queue the mail to the new address when it isn't blank
- [x] 2.3 `POST auth/verify-email/send/` (signed in, `VerifyEmailSendThrottle` on `UserRateThrottle`, `verify_email_send: 5/hour`): `400` with a reason for no address or already verified
- [x] 2.4 `POST auth/verify-email/confirm/` (`AllowAny`, no authentication classes, `VerifyEmailConfirmThrottle`, `verify_email_confirm: 20/hour`, input serializer): one generic `400` for every unusable token, success sets the flag with an `update_fields` save
- [x] 2.5 Tests: mail on register with and without an address, mail and reset on change, case-only change keeps state, change to blank resets without mail, expired / tampered / stale-address / deleted-account tokens share one answer, confirm twice, confirm signed out, send-again refusals and throttle, a raising mail backend fails nothing, a JSON array body is a `400`

## 3. Frontend

- [x] 3.1 Add `email_verified` to `AuthUser`, and `sendVerificationEmail()` / `confirmEmail(token)` to `userApi.ts` (`confirmEmail` on `publicApi`)
- [x] 3.2 Add `isVerifyEmailPath()` to `postLoginPath.ts` and include it in `App.tsx`'s public-path check
- [x] 3.3 Load the `frontend-design` skill, then add `VerifyEmailPage` at `/verify-email/:token` inside `AuthStage` with `usePageTitle`, its own `ErrorBoundary` route, a confirm button that holds while the request runs, and success and invalid-link screens
- [x] 3.4 After a successful confirm in a signed-in tab, refetch the profile and pass it to `setUserData`
- [x] 3.5 `ProfileModal.tsx`: a Verified / Unverified tag by the Email label and "Send again" for an unverified address, success only after the await, errors through `getApiError`
- [x] 3.6 Jest tests: the page's three states, no request on load, the tag states, send-again success, `429` and refusal

## 4. Deploy and E2E

- [x] 4.1 `nginx.conf`: add `/verify-email/` to the `redacted` URI map, the referer map and `$referrer_policy`; extend `test_nginx_conf.py` for all three
- [x] 4.2 Add `email_verified` to the mock user in `e2e/fixtures.ts` and `e2e/python/conftest.py`, and add an e2e case for the confirm page (signed out) and the Unverified tag
- [x] 4.3 Run `npm run typecheck`, `npm run lint`, Jest, the touched e2e, backend pytest, `ruff check backend/` and `makemigrations --check --dry-run`; report the nginx change as statically checked only until CI's `docker` job runs
- [x] 4.4 Update `README.md`, `docs/ARCHITECTURE.md`, `CLAUDE.md` (token-URL list, throttle scopes), `CHANGELOG.md` and mark idea 88 in `ideas.md`
