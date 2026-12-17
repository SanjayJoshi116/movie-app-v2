## Why

A new user's history is usually on another site. The TMDB import helps only people who use TMDB; IMDb lets its users export their ratings and watchlist as CSV files, and each row has an exact id (ideas.md 14).

## What Changes

- "Import from IMDb" in Edit Profile and on the empty library pages reads an IMDb export and adds its ratings or watchlist titles.
- For ratings it asks once whether the rated titles should also be marked watched, on the day they were rated.
- Titles are looked up by their IMDb id at a steady pace, with progress. The import can be stopped and continued, and what was added stays.
- Episodes, games and podcasts are left out and counted; titles TMDB doesn't know are listed.

## Capabilities

### New Capabilities

- `imdb-import`: reading an IMDb export into the library.

### Modified Capabilities

- `ci-pipeline`: the new parser joins the generated-input checks.

## Impact

- Frontend only: a parser on the `csvParse.ts` helpers, a paced lookup over `findByImdbId`, a dialog, and entries in `ProfileModal` and the empty library pages. Writes go through `bulkImport()`.
- No backend change and no new kind of TMDB request.
