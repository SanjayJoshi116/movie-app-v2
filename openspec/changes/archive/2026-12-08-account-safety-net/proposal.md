## Why

Deleting an account is instant and permanent, yet the Danger Zone tab offers no backup; the export sits on another tab. And there is no way to empty a library: watched, the watchlist and list items each have a clear, but ratings, follows and episode progress don't, and imports only add. Undoing a wrong import or going back to a backup today means deleting the account (ideas 82 and 100).

## What Changes

- The Danger Zone tab gets "Download a backup first", using the same export and the same rule as the Data tab: no file is written when a part of the library failed to load, and the failed parts are named with a Retry.
- A new "Clear my library" action in the Danger Zone, confirmed with the account password. It removes the watched history, watchlist, ratings, lists with their items, followed people and episode progress in one step, all or nothing, and keeps the account, profile, photo, TMDB connection and device preferences.
- The password check shares the per-username failure limit with sign-in.
- Ratings already sent to a connected TMDB account stay on TMDB; the dialog says so.
- After a clear, every loaded part of the library in the tab is reloaded, and recommendations are recomputed once.
- "Import All from Backup" can then restore a backup into the empty library, which gives an exact restore.

## Capabilities

### New Capabilities

- `library-reset`: clearing a whole library in one password-gated step.

### Modified Capabilities

- `data-backup`: a backup is offered next to the destructive account actions.

## Impact

- Backend: new `POST /api/auth/clear-library/` in `auth_views.py` and `urls.py`, an input serializer, tests. No migration.
- Frontend: `ProfileModal.tsx` (Danger Zone), `userApi.ts`, Jest, the Python profile e2e, base mocks unchanged (the call is made only on the action).
- No new dependency.
