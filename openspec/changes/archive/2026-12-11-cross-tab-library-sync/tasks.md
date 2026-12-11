## 1. Channel

- [x] 1.1 Add `src/utils/crossTabSync.ts`: feature-detected `BroadcastChannel("cinedb-library")`, collection names type, `announce(collections)` (500 ms per-collection coalescing, posts `{ v: 1, userId, collections }` only while the session is current and an account is bound), `subscribe(handler)` returning an unsubscribe, and a test reset helper
- [x] 1.2 `src/api/userApi.ts`: response interceptor that maps a successful non-GET request's path to collections (table in design.md) and calls `announce`; `/library/snapshot/` excluded

## 2. Quiet reloads

- [x] 2.1 `useWatched`, `useWatchlist`, `useRatings`, `useAbandoned`: `reload({ quiet })` keeps the list, doesn't touch `reloading` or `error`, never rethrows; same `guardedReload` seqs
- [x] 2.2 `useLists`: `reloadLists({ quiet })` the same
- [x] 2.3 `FollowedPeopleContext`, `MutedTitlesContext`: `quietReload()` that refetches through the existing guarded path without resetting `loaded`, and does nothing until the list was requested in this tab
- [x] 2.4 Expose the new functions through the existing context types

## 3. Receiver

- [x] 3.1 Add `src/components/CrossTabSync.tsx`: subscribes, ignores messages unless authenticated and `userId` matches, batches collections (300 ms), waits while hidden and runs once on `visibilitychange`, clears on sign-out; maps collections to the quiet reloads, notifications `refresh`, `notifyEpisodeProgressChanged()`, `notifyDismissedChanged("restored")`
- [x] 3.2 Mount it once in `src/index.tsx` inside `MutedTitlesProvider`

## 4. Tests

- [x] 4.1 Jest `crossTabSync.test.ts`: no-op without `BroadcastChannel`; coalescing (an import's chunks → one message); nothing sent for another session generation
- [x] 4.2 Jest interceptor test: path → collections table, GET and failed requests announce nothing, snapshot excluded
- [x] 4.3 Jest `CrossTabSync.test.tsx`: matching account runs the mapped reloads once per batch; other account and signed-out ignored; hidden waits until visible; quiet reload keeps the list and shows no error on failure
- [x] 4.4 Playwright `e2e/cross-tab-sync.spec.ts`: two pages in one context, mark watched in one, the other's Watchlist shows it watched (mocks stateful per test)
- [x] 4.5 `npm run typecheck`, `npm run lint`, the changed Jest files and the new spec (the e2e spec left to CI)

## 5. Docs

- [x] 5.1 CLAUDE.md (cross-tab sync: interceptor announce table, quiet reloads, a new collection joins the table and `CrossTabSync`), `docs/ARCHITECTURE.md` (why BroadcastChannel, why interceptor, why quiet), README features and test list, features.txt
