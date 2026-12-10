## 1. Hook

- [x] 1.1 Add `isPageVisible()` and replace the interval in `useNotificationsState` with a self-rescheduling timeout that stops while hidden; record `lastPollAt` when a refresh starts
- [x] 1.2 `visibilitychange` listener: on visible, refresh once if a poll or follow refresh is due, else reschedule for the remaining time; remove the listener on sign-out/unmount
- [x] 1.3 Follow-change debounce: when it fires hidden, mark `pendingFollowRefresh` instead of refreshing

## 2. Tests and docs

- [x] 2.1 Jest (fake timers, stubbed visibility): no requests while hidden; one on return past due; none on quick switch; pending follow refresh sent once on return; sign-out while hidden clears state
- [x] 2.2 CLAUDE.md: note the visibility rule in the notifications provider bullet; ideas.md 130 status
- [x] 2.3 Run typecheck, lint and the changed Jest files
