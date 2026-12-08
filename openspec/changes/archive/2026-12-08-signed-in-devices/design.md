## Context

See proposal.md for motivation. Checked in the code and the installed simplejwt on 2026-12-07:

- `ROTATE_REFRESH_TOKENS` and `BLACKLIST_AFTER_ROTATION` are on; refresh lifetime 7 days, access 60 minutes.
- `TokenRefreshSerializer.validate` rotates the same token object (`set_jti`, `set_exp`, `set_iat`, `outstand`), so custom claims survive rotation, and `access_token` copies every claim except type, `exp`, `jti` and `iat`.
- Each rotation blacklists the old `OutstandingToken` row and records a new one; the row stores the encoded token and `created_at`. So a live session is one non-blacklisted, unexpired row, and its `created_at` is the last refresh.
- Tokens are issued in three places through `_tokens_for_user`: login, register and a profile password change.
- `SafeTokenRefreshSerializer` already checks the password claim before rotating, because a refresh racing a revoke could otherwise outlive it.
- Logout is simplejwt's stock blacklist view.

## Goals / Non-Goals

**Goals:** list sessions, end one, end all others, with no window in which an ended session can rotate past the end.

**Non-Goals:** stopping an ended session's access token before it expires (that needs a database read on every request), IP addresses or locations, new-device emails, a full user-agent parser, "remember this device".

## Decisions

1. **Claims on the token, not a session table.** `sid` (random hex), `dev` (label) and `sat` (sign-in time, epoch seconds) are set when the pair is issued. The list is built by decoding the user's unexpired `OutstandingToken` rows. Alternative: a `UserSession` table updated on every refresh; rejected because it duplicates what the token table already records and adds a write to the refresh path.
2. **Rows are decoded without verification.** They are the server's own stored tokens, read from its own table; only the payload is needed.
3. **The label is built from a fixed vocabulary**: browser (Edge, Opera, Samsung Internet, Firefox, Chrome, Safari, else "Browser") and system (Windows, Android, iOS, macOS, ChromeOS, Linux, else "Unknown system"), matched in that order because user agents nest (Edge and Opera contain "Chrome", Android contains "Linux"). Nothing from the header is copied into the token, so a crafted user agent can't put text in the UI.
4. **An ended session is recorded, not only blacklisted.** New model `EndedSession(user, sid unique, expires_at)`. Blacklisting the live row alone loses to a refresh in flight: it has passed the blacklist check and will record its rotated token afterwards. The refresh serializer therefore rejects an ended `sid` before rotating, and checks again after rotating; if the session was ended in between, it blacklists the token it just issued and rejects. With the end written before the blacklisting, one of the two checks always sees it. (Revised in review: a check after rotating still missed a refresh whose new row landed after the end read the rows, so the end and every refresh now run in a transaction holding the user's row lock, and only the check before rotating remains.)
5. **Ending all others covers sessions mid-rotation.** The set of session ids is taken from every unexpired row of the user, blacklisted ones included (a rotating session's old row is already blacklisted and its new one not yet written). All except the caller's are recorded as ended, then every live row not belonging to the caller's session is blacklisted, unlabelled rows included.
6. **`EndedSession` rows expire** one refresh lifetime after they are written (no token of that session can be valid longer) and are pruned on each write, like `LoginFailure`.
7. **Unlabelled sessions get claims at their next refresh.** Before delegating, the serializer adds `sid`, `dev` (from the refreshing request's user agent) and no `sat` to a token that lacks them and re-encodes it with the same `jti`, so the stock rotation carries them on. Their sign-in time shows as unknown.
8. **A profile password change keeps the session's identity**: the new pair copies `sid`, `dev` and `sat` from the request's access token. All other sessions are revoked as today.
9. **Endpoints.** `GET /api/auth/sessions/` answers `{"sessions": [{id, device, signedInAt, lastActiveAt, current}]}` (an object, not a list endpoint, so the paginated-mock rule doesn't apply), current first, then by last active. `DELETE /api/auth/sessions/<sid>/` ends one that belongs to the caller; the caller's own session is refused with `400` (that is what logout is for); an unknown id is `404`. `POST /api/auth/sessions/end-others/` answers the number ended. All three need a signed-in user and use the default user throttle.
10. **UI.** A Devices tab in Edit Profile, loaded when the tab is first opened (loading, `LoadError` with retry, list). Each row: label, "Signed in" and "Last active" through `formatDateDMY`, a "This device" tag, and a `ConfirmIconButton` to sign out. "Sign out all other devices" sits below with a confirm. A note states the up-to-60-minute delay. Writes hold the dialog busy and reload the list.

## Risks / Trade-offs

- [The label is a guess] → It is only for telling sessions apart; times and "This device" do the rest.
- [An ended session keeps working up to 60 minutes] → Same as after a password change; stated in the UI. A stolen device should still prompt a password change.
- [Two extra reads on every refresh] → Both are single-row lookups by a unique `sid`.
- [Decoding many rows] → Only unexpired rows are read, and startup flushes expired ones; a user has a handful.

## Migration Plan

One additive migration (`EndedSession`). Existing tokens keep working and pick up claims as they refresh. Rollback: remove the views and the serializer checks; leftover claims are ignored.
