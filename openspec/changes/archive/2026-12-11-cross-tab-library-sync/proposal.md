## Why

A title marked watched in one tab still shows as unwatched in the user's other tabs until they reload, and so does everything built on it: the Watchlist's watched filter, the rate queue, hot takes, the Didn't finish shelf the watched add emptied. Sign-in and sign-out already reach other tabs (`storage` events); library changes never do (ideas.md 61).

## What Changes

- After a write to the user's library succeeds (watched, watchlist, ratings, Didn't finish, lists, follows, titles hidden from notifications or For You, episode progress, notifications marked seen, a bulk import or remove, clearing the library), the tab tells the browser's other tabs of the same app which collections changed. No data is sent, only the collection names and the account.
- A tab bound to the same account reloads those collections in the background, keeping what it shows until the new data arrives (no loading skeleton, no error screen if the background reload fails). Several changes in a row cause one reload.
- A hidden tab waits until it is shown again, then reloads once.
- A message for another account, or reaching a signed-out tab, is ignored. Sign-in and sign-out keep using the existing mechanism.
- Browsers without cross-tab messaging keep today's behavior.

## Capabilities

### New Capabilities
- `cross-tab-sync`: library changes made in one tab reach the user's other open tabs of the app without a manual reload.

### Modified Capabilities
<!-- none -->

## Impact

- New `src/utils/crossTabSync.ts` (channel, announce, subscribe) and a `CrossTabSync` component mounted once in `src/index.tsx` inside the providers.
- `src/api/userApi.ts`: a response interceptor that announces the collections a successful write touched.
- Library hooks and contexts (`useWatched`, `useWatchlist`, `useRatings`, `useAbandoned`, `useLists`, `FollowedPeopleContext`, `MutedTitlesContext`): a quiet reload that keeps the list and doesn't set the loading or error state. Notifications, episode progress and hidden-from-For-You reuse their existing refresh/notify functions.
- Jest tests; one Playwright spec with two pages in one browser context. No backend or API change.
