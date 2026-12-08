## Why

When a user's TMDB session stops working (revoked on TMDB's side, or expired), every rating sync fails, the failure is only logged, and Edit Profile keeps saying "Connected" because the status is just "a session is stored". Ratings drift apart with nothing telling the user (idea 81).

## What Changes

- When TMDB refuses a rating sync because of the user's session, the connection is marked as needing reconnect. TMDB answers a bad session and a bad server key with the same HTTP `401`; they differ only in the body's `status_code` (3 for the session, 7 for the key, confirmed against TMDB on 2026-12-07). Only code 3 marks the connection, so a wrong server key never flags every user.
- The stored session is kept until the user reconnects or disconnects.
- While a connection is marked, rating syncs are skipped instead of sending a call TMDB will refuse.
- The TMDB status answer gains `needsReconnect`. Edit Profile shows "Needs reconnecting" with a Reconnect button (the existing connect flow) and Disconnect, and says that new ratings aren't reaching TMDB.
- A successful connect clears the mark; disconnecting clears it too.
- Live TMDB checks pin the two error bodies.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `account-security`: a TMDB connection that TMDB no longer accepts is reported as needing reconnect.

## Impact

- Backend: `models.py` (`TMDBProfile.needs_reconnect`) with a migration, `tmdb_client.py` (a helper that reads TMDB's `status_code` from an error), `ratings_views.py` (`_sync_to_tmdb`), `tmdb_views.py` (status, connect, disconnect), tests, `test_tmdb_live.py`.
- Frontend: `ProfileModal.tsx`, `userApi.ts` types, e2e status mocks.
- No new dependency. Ratings made while the connection was broken are not sent afterwards; that is idea 120.
