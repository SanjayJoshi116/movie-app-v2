## Context

The four hooks share an identical skeleton (checked 2026-12-11): `useState` of the collection, `loadedGen`/`reloading` → `isLoading`, `loadedOkGen` → `hasLoaded`, `error`, `writeSeq`, `reloadSeq`, `inflight = createInflight({ onSettle: writeSeq++ })`, `dbIdMap`, a ref plus setter that updates it synchronously (except `useRatings`, whose ref is assigned on render), a `reload({ quiet })` that runs `guardedReload(writeSeq, fetchAllPages(path), apply, { reloadSeq, onSettled })` with session checks, and an effect that resets on sign-out and reloads on sign-in. They differ in: the state shape (lists vs `useRatings`' map keyed by `titleKey`), the row mapping, `useAbandoned`'s derived view that drops watched titles (and prunes `dbIdMap`), `useWatchlist`'s pins, and each one's writes.

## Goals / Non-Goals

**Goals:** each shared rule written once; per-hook files hold only what differs; identical public shapes and behavior, proven by the existing tests passing unchanged.

**Non-Goals:** merging the writes (add/remove differ in body and endpoint), changing `useLists` (nested items, per-list inflight groups), `FollowedPeopleProvider`, or the contexts; a query library.

## Decisions

- **A hook, not a factory.** `useLibraryCollection<S, DTO>({ path, toState: (rows) => { state: S; ids: Record<string, number> }, empty: S })` returns `{ state, stateRef, setState, dbIdMap, inflight, isLoading, hasLoaded, error, reload }`. A hook composes with each hook's own `useCallback`s and context reads (`useAbandoned` reads `WatchedContext`); a `createLibraryCollection` factory returning a hook adds indirection for nothing.
- **`toState` returns the id map with the state,** so the load writes `dbIdMap` and the state together, as each hook does now, and `useRatings`' map shape fits without special cases.
- **The ref-backed setter becomes the only setter for every hook,** `useRatings` included. Its render-time `ratingsRef.current = ratings` goes.
- **Migrate one hook per step, each step green.** Order: `useWatchlist` (closest to the pure skeleton), `useWatched`, `useAbandoned` (derived view stays in the hook, over `state`), `useRatings` (map state). After each, run that hook's tests and the cross-cutting ones (`sessionGeneration`, `quietReload`, `libraryOrdering`, `removeMany`, `CrossTabSync`).
- **The core's own test** pins the shared rules directly (newest reload wins, a write settling during a reload reruns it, quiet reload keeps the list and stays silent, sign-out drops a late response, `isLoading` true on the first signed-in render), so later changes see a failure in one place.

## Risks / Trade-offs

- [A subtle per-hook difference is flattened (effect deps, the order of `setError`/`setLoadedOkGen`)] → move one hook at a time; the per-hook tests already pin these orders; compare each hook's diff for any dropped line before moving on.
- [`useCallback` identities change, re-running effects in consumers] → the core memoizes `reload`/`setState` on the same deps the hooks use (`isAuthenticated`); `CrossTabSync` and pages depend only on the returned functions.
- [Conflicts with `watch-date-picker`, which edits `useWatched.addRaw`] → that edit is in a write the core doesn't touch; apply either order, rebase the small hunk.
