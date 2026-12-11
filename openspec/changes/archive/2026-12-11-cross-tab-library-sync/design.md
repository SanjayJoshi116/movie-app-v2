## Context

See proposal.md for why. Tabs already follow sign-in and sign-out through `storage` events (`AuthProvider`), and every request is bound to the tab's account (`bindSessionUser`; the interceptor refuses requests while the stored user differs). Each library collection lives in one hook or provider with a `reload()` that goes through `guardedReload` (a reload that raced a write reruns; the newest of overlapping reloads wins). Those reloads set the hook's `reloading` flag, which pages read as `isLoading` (skeleton), and record failures in `error` (`LoadError`). `FollowedPeopleContext.reload()` and `MutedTitlesContext.reload()` reset `loaded`, so Follow buttons disable and Following shows its loading state. Episode progress (`notifyEpisodeProgressChanged`), the For You hidden list (`notifyDismissedChanged`) and the bell (`useNotifications().refresh`) already have in-tab refresh signals. Imports, clears and bulk removes go through `userApi` like single writes. Background tabs don't poll (`isPageVisible`, notifications-visible-poll).

## Goals / Non-Goals

**Goals:**
- One announce point, so a new write path is covered without remembering to call anything.
- A reload caused by another tab is invisible except for its result.

**Non-Goals:**
- No data in messages and no shared store: each tab reloads from the server, under its own session checks.
- No single notifications poller shared between tabs (hidden tabs already don't poll).
- No sync of device preferences (theme, region, spoiler shield): they already live in `localStorage`, per device, and change rarely.
- No cross-tab sync of Stats or For You answers: they're read on page open and computed server-side.

## Decisions

- **`BroadcastChannel("cinedb-library")`, one per tab, in `src/utils/crossTabSync.ts`.** A channel never delivers a message to the object that posted it, so a tab doesn't reload its own change. Message: `{ v: 1, userId, collections: string[] }`. Feature-detected (`typeof BroadcastChannel`): absent → announce and subscribe are no-ops (Jest's jsdom, old browsers). Alternative: `storage` events on a scratch key; rejected, they write `localStorage` on every change and fire in every tab of the origin, including a signed-out one.
- **Announce from a `userApi` response interceptor.** On a 2xx answer to a non-GET request, the URL path picks the collections: `/watched/` → watched and abandoned (a watched add drops the shelf row server-side), `/watchlist/` → watchlist, `/ratings/` → ratings, `/abandoned/` → abandoned, `/lists/` → lists, `/followed-people/` → followed and notifications, `/episode-progress/` → episodeProgress and notifications, `/notifications/mark-seen/` → notifications, `/notifications/muted/` → muted and notifications, `/recommendations/dismissed/` → dismissed, `/auth/clear-library/` → every collection. `/library/snapshot/` (title, poster and score refreshed when a detail page opens) isn't announced: cosmetic, and each tab refreshes it on its own visit. The sender coalesces for 500 ms per collection, so an import's chunks make one message. It sends only while the tab's session is current, with the bound account id. Alternative: announce from each hook's inflight `onSettle`; rejected, imports, clears and restores write outside the hooks, so each would need its own call.
- **`CrossTabSync` component, mounted once in `index.tsx` inside every provider.** It reads the contexts with `useContext` (never the lazy readers, so a message doesn't start the lazy follows or mutes fetch) and maps each collection to a function: library hooks' `reload({ quiet: true })`, `reloadLists({ quiet: true })`, followed and muted providers' new `quietReload()` (only once their list was requested in this tab), notifications `refresh`, `notifyEpisodeProgressChanged()`, `notifyDismissedChanged("restored")` (keeps this visit's local entries). Messages are ignored unless `useAuth().user?.id` equals the message's `userId` and the tab is authenticated.
- **Receiver batching and visibility.** Collections from messages are added to a pending set; a 300 ms timer runs them while the tab is visible. While hidden, the set waits for `visibilitychange` to visible, then runs once. Sign-out clears the set and the timer.
- **Quiet reload.** The hooks' `reload` takes `{ quiet?: boolean }`: quiet skips `setReloading(true/false)` and never sets `error` or rethrows; it still goes through `guardedReload` with the same `writeSeq` and `reloadSeq`, so a write in this tab that settles during it reruns it, and a newer reload's result wins. The followed and muted providers get the same via a `quietReload` that refetches without resetting `loaded`.

## Risks / Trade-offs

- [A watched add in one tab reloads watched and the shelf in every other tab: two requests per tab per change] → coalesced (500 ms send, 300 ms receive) and skipped while hidden; a library is one to four 500-row pages.
- [A tab with an unsaved edit (a rating dialog) gets a reload under it] → reloads replace the collection, not open dialogs; `guardedReload` already keeps a newer local write.
- [An announced write that the other tab can't see yet (replica lag)] → single database, read-your-writes; not a concern here.
- [Two tabs on two accounts in two windows of one browser profile] → impossible by design (one tab, one account, `storage` reloads a tab whose account changed); the `userId` check is a second guard.
