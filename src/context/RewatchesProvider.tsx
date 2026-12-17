import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  currentSessionGeneration, deleteRewatch, getRewatchCount, isCurrentSession, logRewatch, SessionEndedError,
  type RewatchInput,
} from "../api/userApi";
import { useLibraryCollection, type CollectionLoad } from "../hooks/useLibraryCollection";
import type { MediaType } from "../types";
import type { RewatchDTO } from "../types/domain";
import { insertNewestFirst } from "../utils/insertNewestFirst";
import { rewatchesByTitle } from "../utils/rewatchesByTitle";
import { isNotFound } from "../utils/settled";
import { titleKey } from "../utils/titleKey";
import { RewatchesContext, type RewatchesContextType } from "./RewatchesContext";
import { useWatchedContext } from "./WatchedContext";

const EMPTY: RewatchDTO[] = [];
const toState = (rows: RewatchDTO[]): CollectionLoad<RewatchDTO[]> => ({ state: rows, ids: {} });
const keyOf = (r: RewatchDTO) => titleKey(r.mediaId, r.mediaType);

/**
 * rewatches: later viewings of watched titles, loaded only once a page asks
 * (`useRewatches`). They never change what "watched" means: that stays
 * WatchedContext's. The server removes a title's rewatches with its watch, so
 * this drops them when a title leaves the watched list, however it left.
 */
export function RewatchesProvider({ children }: { children: ReactNode }) {
  const [requested, setRequested] = useState(false);
  const {
    isAuthenticated, state, stateRef, setState, inflight, hasLoaded, error: loadError, reload,
  } = useLibraryCollection({ path: "/rewatches/", toState, empty: EMPTY, enabled: requested });
  const { watchedList } = useWatchedContext();

  useEffect(() => { if (!isAuthenticated) setRequested(false); }, [isAuthenticated]);

  const previous = useRef(watchedList);
  useEffect(() => {
    const before = previous.current;
    previous.current = watchedList;
    if (!requested || !isAuthenticated || before === watchedList) return;
    const now = new Set(watchedList.map((w) => titleKey(w.id, w.type)));
    const gone = new Set(before.map((w) => titleKey(w.id, w.type)).filter((k) => !now.has(k)));
    if (gone.size === 0) return;
    // As a write, so a load that started before the removal runs again.
    inflight.current.run("watch-removed", async () => {
      setState((prev) => prev.filter((r) => !gone.has(keyOf(r))));
    }, [...gone].join()).catch(() => undefined);
  }, [watchedList, requested, isAuthenticated, inflight, setState]);

  const request = useCallback(() => setRequested(true), []);
  const retry = useCallback(() => { reload().catch(() => { /* recorded in `error` */ }); }, [reload]);
  const quietReload = useCallback(() => reload({ quiet: true }), [reload]);

  // A rewatch logged after a failed load is in the state alone, without the rest.
  const rewatches = hasLoaded ? state : EMPTY;
  const byTitle = useMemo(() => rewatchesByTitle(rewatches), [rewatches]);
  const rewatchesOf = useCallback(
    (mediaId: number, mediaType: MediaType) => byTitle.get(titleKey(mediaId, mediaType)) ?? EMPTY,
    [byTitle],
  );
  const countFor = useCallback((mediaId: number, mediaType: MediaType) => (
    hasLoaded
      ? Promise.resolve(stateRef.current.filter((r) => r.mediaId === mediaId && r.mediaType === mediaType).length)
      : getRewatchCount(mediaId, mediaType)
  ), [hasLoaded, stateRef]);

  const log = useCallback(async (rewatch: RewatchInput) => {
    const logged = await inflight.current.run(titleKey(rewatch.mediaId, rewatch.mediaType), async () => {
      const gen = currentSessionGeneration();
      const { data, status } = await logRewatch(rewatch);
      if (!isCurrentSession(gen)) throw new SessionEndedError();
      setState((prev) => (
        prev.some((r) => r.id === data.id) ? prev : insertNewestFirst(prev, data, (r) => r.watchedAt)
      ));
      return status === 201;
    }, `log ${rewatch.watchedAt ?? "now"}`);
    // The server answers again: try the load that failed.
    if (!hasLoaded) retry();
    return logged;
  }, [inflight, setState, hasLoaded, retry]);

  const remove = useCallback((rewatch: RewatchDTO) =>
    inflight.current.run(`rewatch ${rewatch.id}`, async () => {
      const gen = currentSessionGeneration();
      try {
        await deleteRewatch(rewatch.id);
      } catch (err) {
        // Already removed in another tab: what was asked for.
        if (!isNotFound(err)) throw err;
      }
      if (!isCurrentSession(gen)) throw new SessionEndedError();
      setState((prev) => prev.filter((r) => r.id !== rewatch.id));
    }, "remove"),
  [inflight, setState]);

  const error = loadError != null && !hasLoaded;
  const value = useMemo<RewatchesContextType>(
    () => ({ rewatches, hasLoaded, error, retry, request, quietReload, rewatchesOf, countFor, log, remove }),
    [rewatches, hasLoaded, error, retry, request, quietReload, rewatchesOf, countFor, log, remove],
  );
  return <RewatchesContext.Provider value={value}>{children}</RewatchesContext.Provider>;
}
