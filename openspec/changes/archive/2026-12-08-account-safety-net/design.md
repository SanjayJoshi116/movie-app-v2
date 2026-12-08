## Context

See proposal.md for motivation. Checked in the code on 2026-12-07:

- `ProfileModal.tsx` has `handleExportAll`, `exportBlocked` and `retryFailedParts` on the Data & TMDB tab; the Danger Zone tab has a password field and a `Popconfirm`.
- Clears exist for watched (`watched_clear`, a raw delete plus one `schedule_refresh`), the watchlist and one list's items. None exists for ratings, follows or episode progress.
- `WatchedEntry` has a `post_delete` signal that schedules a refresh per row; `watched_clear` avoids it with `_raw_delete`.
- Password-gated actions verify with the setter-less `check_password` and share the `LoginFailure` limit (`delete_account`).
- Edit Profile holds itself open while a write runs (`busy`).

## Goals / Non-Goals

**Goals:** a backup one click from deletion; one atomic clear; an exact restore path.

**Non-Goals:** a deletion grace period (dropped, idea 90), deleting ratings on TMDB, clearing per collection (the existing clears stay as they are), a "replace" that clears and imports in one request.

## Decisions

1. **One endpoint, one transaction.** `POST /api/auth/clear-library/` with `{password}` deletes the six collections inside `transaction.atomic()` and answers with the number removed per collection. A half-cleared library is worse than either state. Alternative: the browser calls six clears; rejected because three don't exist and a failure midway leaves a mix.
2. **POST, not DELETE.** The body carries a password; some proxies drop a `DELETE` body. `delete_account` already takes one, and stays as it is.
3. **Same password rules as account deletion:** `PasswordInputSerializer`, the limit checked first, `check_password`, a wrong password counted. A `429` carries `Retry-After`.
4. **Raw deletes, one refresh.** Watched rows go through `_raw_delete` like `watched_clear`; the other models have no per-row signal and nothing referencing them except list items, which go before their lists. One `schedule_refresh` on commit if anything was removed.
5. **TMDB is left alone.** A library can hold 20,000 ratings and each TMDB delete is its own bounded call, so it can't run in the request. The rating lock isn't taken: the clear makes no TMDB call, so no ordering can go wrong. The confirm text states that TMDB keeps its ratings.
6. **The notification checkpoint and recommendation cache rows stay.** The refresh replaces the cache; seen items for people no longer followed are harmless.
7. **Frontend.** The Danger Zone becomes two blocks, "Clear my library" and "Delete account", each with its own password field, under one shared "Download a backup first" button and the shared blocked-export alert. The clear runs while the dialog is held busy, captures the session generation, and on success reloads the watchlist, watched, ratings and lists contexts and calls the followed-people context's `reload()` (which also refreshes notifications). A failed reload shows through each context's own `error`.
8. **Confirmation** is the password plus a `Popconfirm` naming what goes and what stays, as deletion does today.

## Risks / Trade-offs

- [A clear with no backup loses the library] → The backup button sits directly above, and the confirm says the action can't be undone. It isn't forced: a user clearing a test import shouldn't have to download a file.
- [A write from another tab lands during the clear] → It commits before or after the clear's transaction; either result is consistent. The other tab shows stale data until its next load, as after any cross-tab change today.
- [Raw delete skips cascades] → A test pins that nothing references the cleared models other than list items, as `test_watched` does for watched.
