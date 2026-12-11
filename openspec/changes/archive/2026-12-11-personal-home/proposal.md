## Why

Signed-in users land on the Movies grid, which is the same for everyone. What the app knows about them (shows in progress, titles to rate, news from people they follow, pinned watchlist titles, For You, what they watched a year ago) is spread over six pages. A personal start page turns that into one glance with links onward (ideas.md F3, idea 197; it also builds idea 4, "On this day").

## What Changes

- New page `/home`: short horizontal strips, each linking onward, each hidden when it has nothing to show, each with its own retry when its data fails (a failed strip never blanks the others):
  1. **Continue watching**: up to 6 shows with episode progress that aren't marked watched, newest progress first, "S2 E5", linking to the show's episode guide.
  2. **To rate**: the number of watched, unrated titles, linking to the rate queue (shown only when above 0).
  3. **New from people you follow**: the bell's current items (no new request), linking to each title.
  4. **From your watchlist**: pinned titles first (newest pin first), then the newest additions, up to 8.
  5. **For You**: the first stored recommendation section, up to 8 titles, linking to For You.
  6. **On this day**: titles watched on today's date in earlier years, by the watch's own logged day ("1 year ago", "3 years ago").
- `/` and the sign-in default go to `/home` instead of `/movies`. Registration still lands on `/welcome`, and a sign-in that was sent from a page still returns there.
- No new nav row (the sidebar has no height to spare at 1366×768): the sidebar's CINE DB wordmark becomes a link to Home, and Home is the first entry in the phone nav's More drawer.
- Every strip reads data the app already loads or caches; the only new requests are one page of episode progress and up to 6 cached TV detail calls.

## Capabilities

### New Capabilities

- `personal-home`: the signed-in start page and its strips.

### Modified Capabilities

- `login-page`: a direct sign-in lands on `/home`.

## Impact

- New `src/pages/PersonalHomePage.tsx` (the existing `HomePage.tsx` is the Movies grid and keeps its name), strip components under `src/components/home/`, an "on this day" util.
- `App.tsx` (`/home` route, `/` redirect), `postLoginPath.ts` (`DEFAULT_PATH`), `Sidebar.tsx` (wordmark link), `BottomNav.tsx` (More drawer entry).
- Requests: `GET /api/episode-progress/?page_size=12`, `fetchTVDetails` for up to 6 shows (shared and proxy-cached), `GET /api/recommendations/for-you/` (as the For You page does; a stale row starts its normal background refresh).
- E2E: tests that open `/` or sign in without a `from` and expect `/movies` move to `/home` or open `/movies` directly; the Home page's calls get base mocks.
