## Context

See proposal.md for motivation. Checked on 2026-12-07:

- `_sync_to_tmdb` (`ratings_views.py`) runs each rating write's TMDB call under `TMDB_CALL_DEADLINE` and logs any `RequestException`/`ValueError` by type only.
- `tmdb_client._request` calls `raise_for_status()`, so a `401` arrives as an `HTTPError` carrying the response.
- `tmdb_auth_status` answers `{"connected": bool(session_id)}`.
- Live calls with the project's key: a rating write with a bad session answers `401` with `{"status_code": 3, ...}`; the same call with a bad key answers `401` with `{"status_code": 7, ...}`. `/account` and the account lists answer a bad session the same way.
- A session no key can decrypt already reads as `""`, which shows as not connected.

## Goals / Non-Goals

**Goals:** the user learns the connection is broken and can fix it; a server-key problem never touches user state.

**Non-Goals:** asking TMDB on every status check, re-sending ratings missed while broken (idea 120), telling the user at rating time, detecting a broken session before the first failed sync.

## Decisions

1. **A flag on `TMDBProfile`, set by the sync.** `needs_reconnect = BooleanField(default=False)`. Alternative: have the status endpoint call TMDB `/account`; rejected because it puts a TMDB wait and a budget pin on a call Edit Profile makes at every opening, to learn something the next rating sync reveals for free.
2. **`tmdb_client.is_session_rejected(exc)`**: true for an `HTTPError` with status `401` whose JSON body is an object with `status_code == 3`. Any other body (code 7, not JSON, not an object) is false. It sits beside `is_not_found`.
3. **The flag is written with a conditional `UPDATE`** (`filter(user=..., needs_reconnect=False).update(...)`), on the request thread after the deadline call returns, never from the pool thread. No full-row save, so a concurrent reconnect's new session isn't overwritten.
4. **A reconnect must not be flagged by an older sync's late answer.** The sync reads the session id it used; the conditional update also requires the stored session to still be that one. Since the field is encrypted with random output and can't be filtered on, the check is done by reading the row under `select_for_update`, comparing the decrypted value, then updating.
5. **Marked connections skip the sync.** A refused call costs up to the deadline and a TMDB request for nothing. The rating is saved locally as always.
6. **Clearing.** `tmdb_create_session` stores the new session and sets the flag false in the same save. `tmdb_disconnect` sets it false with the blank session.
7. **Status shape** is additive: `{"connected": true, "needsReconnect": true}`. `connected` keeps meaning "a session is stored", so nothing else that reads it changes.
8. **UI.** In Edit Profile's TMDB block a marked connection shows a warning tag "Needs reconnecting", one sentence, a primary "Reconnect TMDB" button on `handleConnectTMDB`, and Disconnect. Colors come from antd tokens (`Tag color="warning"`).

## Risks / Trade-offs

- [TMDB changes its codes] → The live check fails first; the helper then matches nothing and the app behaves as today.
- [TMDB answers code 3 for a reason other than a dead session, such as a temporary permission fault] → The user sees a reconnect prompt they didn't strictly need; reconnecting is one approval and repairs it.
- [Ratings made while marked never reach TMDB] → Stated in the UI; idea 120 is the fix.

## Migration Plan

One additive migration (a boolean with a default). Rollback is dropping the column; nothing else reads it.
