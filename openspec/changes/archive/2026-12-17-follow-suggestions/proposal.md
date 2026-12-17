## Why

The bell, "New from people you follow", the calendar's follow switch and follow scopes only work for people the user follows, and following starts by hand, one person page at a time. The library already knows who the user keeps watching: the local dev library has 140 actors in 8 or more watched films and follows none of them. Suggesting them turns a large existing feature set on with a few taps (idea 22, first of P3).

## What Changes

- A "People you keep seeing" section on the Following page: actors who appear among the top-billed cast of many of the user's watched titles, most seen first, each with how many watched titles they're in and a Follow button. Shown when the user follows nobody too, as the page's way to start.
- Suggestions come from the cast names already saved for watched titles: no TMDB call, no backfill.
- "Not interested" hides a person from the suggestions for good, with Undo; the hidden people are listed on the page and can be brought back.
- The hidden people are a new user-owned collection: in the backup and its restore, the library clear, the Danger Zone text, cross-tab sync and the library limits.
- Saved cast entries also keep the person's photo path from now on, so cards can show faces without fetching; entries saved before show the placeholder until they're refreshed.
- New endpoints: `GET /api/follow-suggestions/`, and hidden suggestions at `/api/follow-suggestions/hidden/` (list, add, remove, bulk restore). Adds a migration.

## Capabilities

### New Capabilities
- `follow-suggestions`: suggesting people to follow from the cast of watched titles, hiding and restoring suggestions, and how the hidden people are kept with the account.

### Modified Capabilities
- `data-backup`: the backup gains the hidden suggestions (`hidden_people.csv`), restored additively like the other collections.

## Impact

- Backend: a `HiddenSuggestion` model and migration (`0049`), `social_views.py` (or a new `suggestion_views.py`) for the endpoints, `tmdb_client.get_details_with_cast` (photo path in `top_cast`), `library_limits.LIMITS`, the clear-library path in `auth_views.py`, URLs, a throttle scope in `settings.py`.
- Frontend: `FollowingPage.tsx`, a `FollowSuggestions` section and a hidden-people section, `userApi.ts`, `useFollowedPeople()` (follow with the acting scope), `backup.ts`, `backupDiff.ts` (`AccountSnapshot`, `diffBackup`, `pickedContents`), `crossTabSync.ts` / `collectionsForWrite`, the Danger Zone text in `ProfileModal`.
- Tests: pytest for the counting, exclusions, ownership and limits; Jest for the section and hidden list; an e2e mock and an axe entry for the Following page with suggestions.
