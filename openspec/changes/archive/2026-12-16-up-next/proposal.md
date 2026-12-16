## Why

Home's Continue watching strip shows up to six shows with the episode the user is on, but not whether there is anything to watch: a show six episodes behind looks the same as one waiting for next season. The server already reads each tracked show's latest and next episode for the bell, so the answer is at hand (ideas.md 13).

## What Changes

- New page `/up-next`: every show the user tracks and hasn't finished, in groups:
  - **Behind**: episodes have aired since the one the user is on, with how many;
  - **On the latest episode**: with the next episode's date, or that the show has ended;
  - **Stalled**: behind, and untouched for 90 days;
  - **Other shows**: TMDB's details don't say whether episodes are waiting;
  - **Not checked yet**: TMDB's details for the show haven't arrived.
- Home's Continue watching strip shows the same status on each show and links to the page.
- One new endpoint serves both. It replaces the strip's six separate detail requests.
- Shows on the Didn't finish shelf are left out.

The idea's binge planner ("4 seasons left = 14 h, finish on …") is not included: newer shows often have no episode length on TMDB.

## Capabilities

### New Capabilities

- `up-next`: the status of every show in progress, and the page that lists them.

### Modified Capabilities

- `personal-home`: Continue watching shows each show's status, leaves out shelved shows, and links to Up Next.

## Impact

- Backend: new `up_next_views.py`, `show_news.py` (cached facts gain season episode counts; key version bumped), a throttle scope in `settings.py`, `urls.py`. No migration.
- Frontend: new `UpNextPage.tsx` and route, `ContinueWatchingStrip.tsx`, `userApi.ts`, the app-wide e2e mocks in both suites.
- TMDB: the same `/tv/{id}` request the bell makes, from the same 6-hour cache.
