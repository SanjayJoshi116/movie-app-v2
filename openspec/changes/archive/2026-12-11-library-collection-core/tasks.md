## 1. Core

- [x] 1.1 `src/hooks/useLibraryCollection.ts`: state + ref-backed setter, `dbIdMap`, generations, `isLoading`/`hasLoaded`/`error`, `writeSeq`/`reloadSeq`/`inflight`, `reload({ quiet })`, sign-out reset + sign-in load effect
- [x] 1.2 (written, passed 2026-12-11) `useLibraryCollection.test.tsx`: newest reload wins, write during reload reruns it, quiet reload keeps list and stays silent, late response after sign-out dropped, `isLoading` true on the first signed-in render, `hasLoaded` kept across a failed reload

## 2. Migrate, one hook per step

- [x] 2.1 (migrated; passed 2026-12-11) `useWatchlist` on the core; its tests + `sessionGeneration`, `quietReload`, `removeMany` pass unchanged
- [x] 2.2 (migrated; passed 2026-12-11) `useWatched` on the core; its tests + `libraryOrdering`, `RateQueuePage` pass unchanged
- [x] 2.3 (migrated; passed 2026-12-11) `useAbandoned` on the core (watched-derived view and `dbIdMap` pruning stay local); `useAbandoned.test.tsx` passes unchanged
- [x] 2.4 (migrated; passed 2026-12-11) `useRatings` on the core (map state, ref-backed setter replaces the render-time ref); `useRatings.test.ts` passes unchanged
- [x] 2.5 Diff review: no hook lost a session check, a `quiet` branch or an effect dependency

## 3. Verify and docs

- [x] 3.1 `npm run typecheck`, `npm run lint`, all `src/hooks/__tests__` plus the component/page tests that use these hooks (`bulkActions`, `detailActions`, `MediaCard`, `ProfileModal*`, `RateQueuePrompt`, `RecommendationsPage`, `CrossTabSync`) (passed 2026-12-11)
- [x] 3.2 CLAUDE.md "Load and write feedback": the shared load rules live in `useLibraryCollection`; a new library collection hook builds on it
