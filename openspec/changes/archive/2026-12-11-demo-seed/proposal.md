## Why

A manual check, a screenshot or a demo starts from a throwaway account with an empty library, so Stats, hot takes, recommendations, the rate page, the calendar's followed releases and the bell all show their empty states. Filling one by hand takes an hour of clicking and still gives a library a few days deep (ideas.md 58). The same realistic library is also what guest mode (29) and a preview environment (241) would start from.

## What Changes

- New management command `python manage.py seed_demo <username>` that creates an account with a realistic library:
  - about 150 watched titles spread over the last two years, with times, time zones, runtimes and platforms;
  - ratings with a few reviews (most watched titles rated, a few rated but not watched);
  - a watchlist with a few pins, a Didn't finish shelf, four lists, followed people with scopes, and episode progress on a few shows.
- The titles come from a fixed data file of real TMDB ids with their title, poster path, score, genres, language, year and runtime, so the command makes no TMDB call. Dates are relative to the day it runs, so the library is always "recent".
- The library goes in through the same validation and bulk-write paths as a backup restore, so library limits and bounds hold.
- The title details from the data file are also stored as the shared title details, so Stats fills genres, language and year from them without a TMDB call (shared-title-metadata).
- The account is created like `create_account`: the registration rules apply, the password comes from a prompt or `--password-stdin`, never an argument. An existing username is refused.

## Capabilities

### New Capabilities
- `demo-seed`: a server command that creates an account with a realistic, recent library from bundled data, for manual checks, screenshots and demos.

### Modified Capabilities
<!-- none -->

## Impact

- New `backend/userdata/management/commands/seed_demo.py` and a bundled data file `backend/userdata/demo_library.json` (in the Docker image, read-only).
- Reuses `create_account`'s account creation, the bulk endpoints (through DRF's request factory, authenticated as the new user) and `media_cache`.
- Tests in `backend/userdata/tests/`. README (Testing / manual checks), CLAUDE.md (Verification: seed instead of an empty throwaway account). No migration, API or frontend change.
