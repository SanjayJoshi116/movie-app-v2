## Why

A bell item leaves only when it ages out of the 30-day window or is marked watched, and a "New from {name}" section keeps a title for two years. Some titles are noise whatever the role scope: a documentary cameo, a reality show an actor appears in, a show a director produced under scope `all`. A per-title "Not interested" drops them for good (ideas.md 129). Built after `follow-role-scopes`, which removes most of the noise at its source; this handles what is left.

## What Changes

- A **Not interested** action on each bell item and each "New from {name}" card. Muting a title removes it from the bell and from every "New from" section, for every followed person, and stops it coming back. For a show, it also hides that show's episode and season news (from `show-news-bell`, if present).
- The removal shows only after the server accepted it; a success toast offers **Undo**.
- The Following page gets a **Hidden from notifications** section listing muted titles (title, type) with **Unmute** each.
- Muted titles are a new user-owned collection, `MutedTitle` (one row per title, limit 1,000): they join the library clear, the backup (`muted.csv`, restored create-only, additive format) and the Danger Zone text, as every collection does.
- API: `GET /api/notifications/muted/` (paginated), `POST /api/notifications/muted/` `{mediaId, mediaType, title}`, `DELETE /api/notifications/muted/<media_type>/<media_id>/`, `POST /api/notifications/muted/bulk/` for restore.

## Capabilities

### New Capabilities
- `notification-mutes`: muting titles from the bell and "New from", managing and restoring them.

### Modified Capabilities
- `data-backup`: the backup carries muted titles.
- `library-reset`: clearing the library also clears muted titles.

## Impact

- Backend: model `MutedTitle(user, media_id, media_type, title, muted_at)` with `unique_together` and a `(user, -muted_at, -id)` index; migration; `library_limits` `muted: 1,000`; views in `notifications_views.py` through `MediaIdentityMixin` serializers, `library_limits.get_or_create`, `bulk_import(limit="muted")`; muted keys excluded in `_window_items` (poll and mark-seen), `followed_people_recommendations`, and the show-news and calendar readers if those changes are applied; `clear_library` raw-deletes it; `test_clear_library` pin; tests.
- Frontend: `muteTitle`/`unmuteTitle`/`fetchMuted` in `userApi.ts`, a `useMutedTitles` hook (inflight slot, session guard, `guardedReload`), Not interested buttons in `NotificationBell` and the "New from" cards, Following page section, backup export/import (`muted.csv`, `csvParse` helpers), Danger Zone text; DTO + `test_e2e_mock_shapes`.
- e2e mocks: the Following page mocks the muted list; it's not an app-wide call (loaded only where shown, and by the bell on first mute).
