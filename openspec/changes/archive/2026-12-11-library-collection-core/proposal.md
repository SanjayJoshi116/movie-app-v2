## Why

`useWatched`, `useWatchlist`, `useRatings` and `useAbandoned` (~730 lines) each carry their own copy of the same load machinery: session generations, `loadedGen`/`loadedOkGen` → `isLoading`/`hasLoaded`, `error`, `writeSeq`/`reloadSeq`, `createInflight`, `guardedReload` with `quiet`, the sign-out reset and a ref-backed setter. Every sweep fixed the same rule four times (fix-hooks-sweep-f2, fix-frontend-state, cross-tab-library-sync), and the copies have already drifted: `useRatings` still syncs its ref on render, which CLAUDE.md forbids for a ref a queued write reads (ideas.md F2, idea 188).

## What Changes

- New internal hook `useLibraryCollection({ path, toState, empty })` holding, once: state + ref-backed setter, `dbIdMap`, session generations, `isLoading`/`hasLoaded`/`error`, `writeSeq`/`reloadSeq`/`inflight`, `reload({ quiet })` over `guardedReload` + `fetchAllPages`, and the sign-out reset.
- The four hooks keep their own writes (add, remove, set rating, pins, `removeMany`, `applySnapshot`, the shelf's watched filter) and their exact public return shape; callers and contexts are unchanged.
- `useRatings` gets the ref-backed setter like the others (the one behavioral correction, invisible today because only `getRating` reads the ref).
- Moved one rule at a time, with the existing per-hook tests as the guard; no test is loosened.
- No spec change: behavior is the same (`skip_specs`).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None (refactor; `.openspec.yaml` sets `skip_specs: true`).

## Impact

- New `src/hooks/useLibraryCollection.ts` (+ a focused test); `useWatched.ts`, `useWatchlist.ts`, `useRatings.ts`, `useAbandoned.ts` shrink.
- Contexts, pages, `CrossTabSync` and API unchanged. CLAUDE.md's load/write feedback bullet names the core as the place these rules live.
