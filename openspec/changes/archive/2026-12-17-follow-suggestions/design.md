## Context

`TMDBMediaCache.top_cast` holds the three top-billed cast members (`[{id, name}]`) of every watched or rated title whose details were fetched (2,306 of 2,322 rows in the local dev library). Recommendations already read it for "Because you like <actor>". Rows older than `CACHE_TTL_DAYS` (7) are refetched when recommendations use them. Follows live in `FollowedPerson` (scope `all`, `acting`, `directing_writing`) and are read on the frontend only through `useFollowedPeople()`. Hiding For You titles (`DismissedRecommendation`) and notification items (`MutedTitle`) are the existing models for "hide for good" collections, with the backup, clear, cross-tab and limits plumbing this change copies.

## Goals / Non-Goals

**Goals:**
- Count, per actor, the user's watched titles whose saved top cast includes them, in one query and no TMDB call.
- A hide-for-good collection that follows every user-owned-collection rule (CLAUDE.md "New user-owned collection").

**Non-Goals:**
- Directors and writers: crew isn't saved, and fetching credits per watched title would cost thousands of TMDB calls.
- Counting rated-but-unwatched titles, or weighting by rating.
- A suggestion strip on Home (the Following page first; Home can reuse the endpoint later).

## Decisions

**Count on the server, from `TMDBMediaCache` joined to the user's watched entries.** One query reads `top_cast` of the cache rows that have a `WatchedEntry` of this user (an `Exists` subquery on `media_id`, `media_type`), and Python counts person ids with a `Counter`. At the library limit of 20,000 watched titles that is 20,000 small JSON values, well under a second. *Alternative:* count in the browser from the watched list: the browser doesn't have `top_cast`, and shipping it would cost far more.

**Thresholds as constants.** At least 3 watched titles (`SUGGEST_MIN_TITLES`), at most 20 suggestions (`SUGGEST_MAX`). Followed people and hidden people are excluded in the query (two `values_list` reads), before ranking. Ties go by name, so the order is stable.

**Photo path joins `top_cast` from now on.** `get_details_with_cast` keeps `profile_path` (string or null) beside `id` and `name`. `top_cast` is a JSON column, not a cache alias, so there's no key version to bump: readers take `profile_path` when present. Old rows gain it as they are refetched. The endpoint answers the newest non-null path it sees for each person. *Alternative:* fetch `/person/{id}` per card through the proxy: up to 20 TMDB calls per page view for a cosmetic detail.

**`HiddenSuggestion` mirrors `DismissedRecommendation`.** Fields: `user`, `person_id` (> 0), `name` (≤ 500, title-style check constraint), `hidden_at` (default now, so a restore keeps it). `unique_together (user, person_id)`, index `(user, -hidden_at, -id)`. Limit `hidden_people`: 1,000, through `library_limits.get_or_create()` for single adds and `bulk_import(limit=…)` for the restore. Endpoints: `GET` (paginated, newest first), `POST`, `DELETE <person_id>/`, `POST bulk/`.

**Endpoint shape.** `GET /api/follow-suggestions/` → `[{personId, name, profilePath, count}]`, under a `UserRateThrottle` subclass with its own scope (`follow_suggestions`, rate in `settings.py`). Serializer-declared input for the hidden endpoints (`personId` bounded by `INT32_MAX`, `name` with `max_length`).

**Frontend.** A `FollowSuggestions` section on `FollowingPage`, above the follows and inside the empty state when the user follows nobody. Its data hook reloads when the follow list or the hidden list changes, drops superseded answers (request id), and renders loading → `LoadError` with Retry → nothing (no suggestions) → cards. Cards are `PersonCard`s (whole card links to the person; Follow and "Not interested" are icon buttons naming the person, so only the photo is the link). Follow goes through `useFollowedPeople().follow(..., "acting")`. "Not interested" writes through a `useHiddenSuggestions` hook, page-local like `useDismissedRecommendations` (`useLibraryCollection` is shaped for title-keyed library rows), with `createInflight` dedupe per person, a silent reload once loaded, and a window event (`notifyHiddenPeopleChanged`) that clears, restores and `CrossTabSync` fire; it shows Undo with `showUndo`. `PersonCard` gains optional `followScope`, `subtitle` and `extraAction` props rather than a second card. The hidden list sits beside `MutedTitlesSection`, with Restore per person.

**Account plumbing.** The collection joins `collectionsForWrite` and `CrossTabSync`, `clear_library` (`_raw_delete`), the backup (`hidden_people.csv`: `person_id,name,hidden_at`, with its import side), `AccountSnapshot`, `diffBackup`, `pickedContents`, and the Danger Zone text.

## Risks / Trade-offs

- [Only top-3 billing is saved] → A character actor billed fourth never counts. Accepted: top billing is what makes someone "a favourite" for most viewers.
- [Titles without saved details don't count] → A few watched titles (16 of 2,322 locally) add nothing. Acceptable; counts say "films you've watched" without claiming completeness.
- [Old rows without photos] → Placeholders until refreshed; the page never fetches to fill them.
- [More plumbing than the feature] → The collection touches ten places; the tasks list each so none is missed.

## Migration Plan

Migration `0049_hidden_suggestions` creates the table; nothing to repair. Rollback: drop the table and the endpoints; `top_cast` rows with `profile_path` are read fine by the old code, which ignores the extra key.
