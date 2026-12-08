## 1. Backend: token and notices

- [x] 1.1 Add `UNDO_CHANGE_TIMEOUT` (7 days) to `settings.py` and token helpers in `auth_views.py`: sign `{user id, old address, digest of the password hash}` with a dedicated salt; verify signature and age
- [x] 1.2 Pass the post-update password hash into the two `on_commit` notice callbacks and build `FRONTEND_URL/undo-change/<token>` there
- [x] 1.3 Rewrite both notice texts: what changed, the link, how long it works; no mention of support

## 2. Backend: securing the account

- [x] 2.1 Add `undo_change` (`POST`, `AllowAny`, no authentication classes, `UndoChangeThrottle`, `undo_change: 10/hour`, input serializer) routed at `auth/undo-change/`
- [x] 2.2 In one `transaction.atomic()` with the user row under `select_for_update`: check the digest against the stored hash, restore the old address under `_email_taken_under_lock` or clear it when taken, set a random usable password, call `_revoke_all_refresh_tokens`, clear the login failures, saving with `update_fields`
- [x] 2.3 On commit, make a reset token with `default_token_generator` and mail the reset link to the old address through `_mail_in_background`, naming the current username and the link lifetime
- [x] 2.4 If `verify-email` is implemented, mark a restored address verified and a cleared one unverified in the same transaction
- [x] 2.5 Answer every unusable token (bad signature, expired, digest mismatch, account gone) with one generic `400`, and success without any address
- [x] 2.6 Tests: both notices carry a link and no "support"; confirm restores the address, old password fails, refresh and access tokens are rejected, failure count cleared, reset mail to the old address works end to end; second use, expiry, later password change, tampering share one answer; old address taken clears the email and still mails; username untouched; a forced error rolls everything back and the link still works; throttle; JSON array body is a `400`; a raising mail backend doesn't fail the request

## 3. Frontend

- [x] 3.1 Add `undoAccountChange(token)` to `userApi.ts` on `publicApi`, and `isUndoChangePath()` to `postLoginPath.ts`, included in `App.tsx`'s public-path check
- [x] 3.2 Load the `frontend-design` skill, then add `UndoChangePage` at `/undo-change/:token` inside `AuthStage` with `usePageTitle` and its own `ErrorBoundary` route: an explanation of what the button does, a "Secure my account" button held while the request runs, and success and invalid-link screens
- [x] 3.3 Jest tests: no request on load, success, invalid link, `429`, connection error

## 4. Deploy and verify

- [x] 4.1 `nginx.conf`: add `/undo-change/` to the `redacted` URI map, the referer map and `$referrer_policy`; extend `test_nginx_conf.py`
- [x] 4.2 Add an e2e case for the page (signed out, mocked success and mocked invalid link)
- [x] 4.3 Run `npm run typecheck`, `npm run lint`, Jest, the touched e2e, backend pytest, `ruff check backend/` and `makemigrations --check --dry-run`; report the nginx change as statically checked only until CI's `docker` job runs
- [x] 4.4 Update `README.md`, `docs/ARCHITECTURE.md`, `CLAUDE.md` (token-URL list, throttle scopes), `CHANGELOG.md` and mark idea 78 in `ideas.md`
