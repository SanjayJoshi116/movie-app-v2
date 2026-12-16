## Context

Library rows store a title, poster and score. `useLibrarySnapshotRefresh` repairs a title when its detail page opens, through `POST /library/snapshot/`, which updates the watchlist, watched, list and shelf rows of one title (never blanking a value). `lookupImportPosters` looks up posters once per title, paced to the proxy's limit, and can be stopped. `WatchedEntry.watched_tz` is blank for imports without a zone on purpose: "unknown" is the honest value, and such a watch is shown in the device's zone. The device's zone reaches the server in `X-Timezone`, read through `timezones.request_tz_name`.

## Goals / Non-Goals

**Goals:** fix both in one action each, with the writes the app already has.

**Non-Goals:** choosing an arbitrary zone; a dedicated page; repairing in the background; refreshing titles and scores that already have a poster.

## Decisions

- **Place: Edit Profile › Data & TMDB**, beside the import and backup that cause and cure these gaps. It's a section in a scrolling tab, not a fifth tab: the tab row is full at 360 px. When idea 198 (settings page) is built it moves along.
- **Device zone, no picker.** Storing the device's zone keeps every day exactly as the user sees it now, so there's nothing to choose and nothing to preview. A picker would let a wrong choice move thousands of days with no way back. The confirmation names the zone for someone who presses it while away.
- **`POST /api/watched/pin-zone/`** takes no body, reads `request_tz_name`, answers 400 when it's blank (never UTC, which would be a guess stored for good), and runs one `UPDATE … WHERE watched_tz = ''`. It answers `{updated}`. `.update()` sends no signals, so no refresh starts. The client then reloads the watched collection.
- **`POST /api/library/snapshot/bulk/`** takes up to 50 items of the existing `LibrarySnapshotSerializer` and runs the same per-title update for each in one transaction. The single view and the bulk one share that function. Fifty keeps it at about 250 small indexed updates per request. One request per title was rejected for the reason the import rules give.
- **Only the poster is sent**, so the server's "a missing value is unknown" rule leaves titles and scores alone.
- **Client flow:** collect titles without a poster from the four loaded collections, one per `titleKey`; look them up in chunks of 50 through `lookupImportPosters` with `sessionGuard()` as its stop; send each chunk's found posters before the next; reload the collections touched at the end. `lookupImportPosters` counts a failed lookup and a title without a poster the same way (`missing`), so it also returns how many failed; its existing callers ignore the new number.
- **Cross-tab:** `collectionsForWrite` gains the bulk path (watchlist, watched, lists, abandoned). The zone path already falls under `/watched/`.
- **Busy state:** reported to the modal the way `DevicesTab` does (`onBusyChange`), so it can't be closed mid-run.

## Risks / Trade-offs

- [Pinning while travelling stores the wrong home zone] → the days still match what was on screen, and the confirmation names the zone.
- [Titles TMDB has no poster for stay listed and can be retried for nothing] → the report says so, and the section's count stays honest. Remembering them would need a stored flag for a cosmetic gap.
- [A long lookup for a large library, about 90 a minute] → progress with a count, and each chunk is written as it finishes, so a stop keeps the finished part.
