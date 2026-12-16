## Why

Two gaps in an imported library stay for good unless the user opens titles one by one or never travels: rows saved without a poster, and watches with no time zone, whose day moves whenever the device changes zone. In the local dev library 43 watches have no poster and 2,120 of 2,150 have no zone (ideas.md 15, second part; runtimes are `library-runtimes`).

## What Changes

- Edit Profile › Data & TMDB gets a "Repair library" section, shown only when something needs repair.
- **Missing posters**: one button looks up every title without a poster, across the watchlist, watched history, lists and the Didn't finish shelf, shows progress, and reports how many were found and how many TMDB has no poster for.
- **Watches without a time zone**: one button fixes their days as this device shows them now, by storing the device's zone on them. The button names the zone and asks for confirmation, since it can't be undone.
- Two endpoints: a bulk form of the library snapshot update, and one that sets the zone.

Not included, although the idea once listed it: flagging shows on Watched with progress mid-season. Watched wins over progress everywhere on purpose, and `finish-show` covers the usual case.

## Capabilities

### New Capabilities

- `library-repair`: finding and fixing stored library rows that lack a poster or a time zone.

### Modified Capabilities

- `local-dates`: a watch logged without a zone can be given one later, by the user's own action.

## Impact

- Backend: `library_views.py` (bulk snapshot), `watched_views.py` (zone), `serializers.py`, `urls.py`. No migration.
- Frontend: `ProfileModal.tsx` (a new `LibraryRepair` component), `userApi.ts`, `crossTabSync.ts`, `importPosters.ts`.
- TMDB: the existing paced poster lookup, about 90 titles a minute, through the proxy.
