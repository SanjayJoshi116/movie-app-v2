## Why

The Release Calendar shows only the 7-day window's most popular releases, so a small film from a director the user follows is missing from the one page meant for "what's coming out" (ideas.md 133). The server already holds each followed person's dated upcoming credits in the shared person-credits cache (the `new` list), so they can be added without a TMDB call.

## What Changes

- A **From people you follow** switch on the Release Calendar. When on, the calendar adds the window's dated titles from the user's followed people to the popular releases, deduplicated, each marked with who it comes from ("Followed: <name>").
- The switch is remembered for the tab session (sessionStorage, like the calendar's title filter) and defaults to off. The media-type filter and title filter apply to these titles too, and the `.ics` export holds exactly what is shown (existing rule).
- New endpoint `GET /api/followed-people/upcoming/?from=YYYY-MM-DD&to=YYYY-MM-DD`: reads the cached `new` lists only (no TMDB call in the request), keeps credits dated in the range, applies each follow's scope, merges people per title, and reports how many followed people have nothing cached yet. The range is at most 31 days.
- If people aren't cached yet, the calendar says some followed people's releases aren't loaded yet (the bell's poll fills them). If the endpoint fails, the popular releases still show, with an inline error and retry for the followed part only.
- Announced titles without a date stay on the Following page.

## Capabilities

### New Capabilities
<!-- none -->

### Modified Capabilities
- `release-calendar`: optional followed-people titles in the calendar and their endpoint.

## Impact

- Backend: `social_views.followed_people_upcoming` (+ URL, query serializer for `from`/`to`), reading `credits_cache()` through a cache-only helper beside `cached_recent_credits`; scope filtering through `credits_in_scope` from `follow-role-scopes`; tests.
- Frontend: `CalendarPage.tsx` (switch, merge into groups, "Followed" tag, partial-load note, error + retry), `fetchFollowedUpcoming()` in `userApi.ts`, DTO type; Jest.
- e2e: calendar spec mocks the new endpoint when the switch is on; the switch is off by default, so existing calendar tests make no new call.
- Depends on `follow-role-scopes` (scope filter, `person:v4` keys).
