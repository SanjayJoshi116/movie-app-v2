## Context

`CalendarPage` fetches TMDB discover (movies and/or TV, popularity, 3 pages each) for today → today+7 in the device's zone, dedupes by `type-id`, groups by date, filters by title, and exports what's shown (`buildIcs`). Each followed person's `person:v4:<id>:new` entry (after `follow-role-scopes`) holds credits dated from 730 days ago onward, future ones included, with roles. The poll writes `new` and `recent` together on every fetch, so people the bell has polled within the 6-hour TTL are cached.

## Goals / Non-Goals

**Goals:** no TMDB call per calendar view for this; the popular list and the followed list fail independently; one rule for scope (shared helper).

**Non-Goals:** fetching uncached people from the calendar (the bell already does, bounded); a "followed only" view (the switch adds; the title filter narrows); undated announcements.

## Decisions

- **Separate endpoint, cache-only.** `GET followed-people/upcoming/?from&to` reads `credits_cache().get_many` for the user's follows (one query for follows, one cache read), filters with `credit_date` in `[from, to]` and `credits_in_scope`, merges per `(id, media_type)` collecting person names (`personLabel` rule server-side: blank → "Person <id>"), returns `{items: [{id, type, title, posterPath, releaseDate, voteAverage, people: [..]}], uncachedPeople: n}` sorted by date. `from`/`to` through a small query serializer (`DateField`, span ≤ 31 days, `to >= from`). Default user throttle; no TMDB budget needed because there's no TMDB call.
  - Alternative: compute on the client from `/recommendations/followed-people/`. Rejected: that endpoint covers only the 10 newest follows and does TMDB fetches.
  - Alternative: have the calendar call the poll endpoint. Rejected: that one returns the past 30 days and spends the notifications rate.
- **Window from the device.** The client sends its local `today` and `today+7` (the same strings it sends to discover), so "whose day" stays the device's (local-dates rule) and the server does no zone math.
- **Fetch only while the switch is on**, alongside the discover requests, under the same `requestId` guard (a later filter or switch change drops an older answer). Separate state: `followedItems`, `followedFailed`, `followedUncached`. The merge happens in a `useMemo` before grouping, so the title filter and export see one list.
- **Marking:** merged items carry `followedBy?: string[]`; the card shows a `Tag` "Followed: A, B" (two names, then "+n"). The `.ics` description doesn't change.
- **Switch persistence:** `sessionStorage` key beside `SS_SEARCH`, cleared with the other session state through the existing sign-out path (it's account-specific: `saveSessionCache` is not needed since it's a change-triggered write).

## Risks / Trade-offs

- [A user who never opens the bell has a cold cache] → the poll runs in the background on every authenticated page, so the cache warms within minutes; the note tells the user meanwhile.
- [Scope helper not there yet] → change depends on `follow-role-scopes`; tasks check it first.
