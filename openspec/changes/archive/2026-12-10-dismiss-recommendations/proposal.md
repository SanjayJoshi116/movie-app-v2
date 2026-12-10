## Why

A recommendation card has no "no": a title the user will never watch comes back on every refresh, and the only way to get rid of it is to mark it watched or rate it, which corrupts the history and the taste data the recommendations are built from (ideas.md 140). "Seen it" from the same idea already exists: every card's eye button opens Mark as Watched.

## What Changes

- A **Don't recommend** action on every For You and personalized card, named for its title. Once the server accepted it the card leaves the page; a success toast offers **Undo**. ("Not interested" stays the label of the notification mute on "New from" cards, which does something else.)
- A dismissed title is never recommended again: excluded from both computes and removed from stored sections when served, so no refresh is needed and none is scheduled.
- For You gets a **Hidden from For You** list (loaded only when opened) with **Show again** per title.
- Dismissals are a new user-owned collection, `DismissedRecommendation` (one row per title, limit 5,000): they join the library clear, the backup (`dismissed.csv`, restored create-only, additive) and the Danger Zone text.
- API: `GET/POST /api/recommendations/dismissed/`, `DELETE /api/recommendations/dismissed/<media_type>/<media_id>/`, `POST /api/recommendations/dismissed/bulk/`.

## Capabilities

### New Capabilities
- `recommendation-dismissals`: dismissing recommended titles, keeping them out, reviewing and undoing dismissals.

### Modified Capabilities
- `data-backup`: the backup carries dismissed recommendations.
- `library-reset`: clearing the library clears dismissed recommendations.

## Impact

- Backend: model `DismissedRecommendation(user, media_id, media_type, title, dismissed_at)` with `unique_together` and a `(user, -dismissed_at, -id)` index; migration; `library_limits` `dismissed: 5,000`; views (`recommendations_views` section or a new `dismissed_views.py`) through `MediaIdentityMixin`, `library_limits.get_or_create`, `bulk_import(limit="dismissed")`; `SeedData.excluded_keys` and `_serve_sections` (from `watchlist-in-recs`) apply it; `clear_library` raw delete + count; `test_clear_library` pin; `test_list_indexes` entry; tests.
- Frontend: API functions + DTO, a lazy `useDismissedRecommendations` hook (inflight per title, `guardedReload`, session guards), the card action and Undo in `RecommendationsPage`, the Hidden list, backup export/import (`dismissed.csv`), Danger Zone text and reload after clear; Jest.
- e2e: the hidden list is loaded only when opened, so no app-wide mock; a TS e2e for dismiss + undo.
- Depends on `watchlist-in-recs` for `_serve_sections`; apply after it.
