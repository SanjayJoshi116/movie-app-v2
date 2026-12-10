## Context

The bell's items come from `_window_items` (poll and mark-seen share it) and "New from" from `followed_people_recommendations`; both exclude watched titles through one `watched_keys` query on the credit ids. `NotificationCheckpoint.seen_items` already holds a capped JSON key list, but it's an implementation detail of unread state. CLAUDE.md requires every user-owned collection to join the library clear, the backup and the Danger Zone text, and new bulk endpoints to go through `bulk_import()`.

## Goals / Non-Goals

**Goals:** one exclusion rule for every followed-people surface; reviewable and reversible mutes; same collection conventions as the rest of the library.

**Non-Goals:** muting a person (dropped as 134: unfollow, or role scopes); muting from browse grids or detail pages (the noise is notification-only); hiding muted titles from search, recommendations or calendar popular releases.

## Decisions

- **A table, not a JSON field.** `MutedTitle(user, media_id, media_type, title, muted_at)` with `unique_together(user, media_id, media_type)` and `Meta.indexes` `(user, -muted_at, -id)` matching the list's `order_by`. A model gets `library_limits.get_or_create`, `bulk_import`, pagination and the raw-delete clear for free; a JSON field on the checkpoint would need its own cap, lock and restore path.
  - Alternative: a list on `NotificationCheckpoint`. Rejected for the reasons above, and because mark-seen rewrites that row on every close.
- **Exclusion helper** `muted_keys(user, ids)` beside `watched_keys`, one query filtered to the credit ids at hand (never the whole table). `_window_items` and "New from" treat muted like watched-for-display, but mark-seen does **not** record muted titles (no need: they're never shown). Show news, when present, checks `(show_id, "tv")` against the same set. The calendar's followed releases, when present, apply it too.
- **Title stored** for the Following page list (no TMDB call to name them), cut to 500 code points like library titles, shown through `mediaLabel`.
- **Frontend:** `useMutedTitles` is lazy (loads when the Following page section mounts or on first mute), with `createInflight` per title key, `guardedReload` and session-generation checks like the library hooks. After a mute or unmute it triggers the notifications refresh (exposed `refresh()` on `NotificationsProvider`) and removes the item locally only after the server answered. Undo calls unmute.
- **Backup:** `muted.csv` (`media_id`, `media_type`, `title`, `muted_at`), written through `buildCSVString`, read with `parseBackupCSV` and the existing `parseId`/`parseTitle`/`normalizeWatchedAt` helpers, restored through `POST notifications/muted/bulk/` after `followed.csv`. Additive: older backups lack the file.
- **Clear:** `clear_library` raw-deletes `MutedTitle` in its transaction and reports `muted`; `test_clear_library`'s model pin updated; frontend reloads the muted hook after a clear.

## Risks / Trade-offs

- [Scope creep into a fourth surface] → the exclusion is one helper; each reader is one call.
- [Users mute by mistake] → Undo in the toast and the Following page list.
- [Order with other changes] → apply after `follow-role-scopes`; if `show-news-bell` or `calendar-followed-people` are already applied, their readers take the helper in this change's tasks; if not, they take it in theirs.
