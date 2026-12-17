import { useState, useEffect, useRef, useCallback } from "react";
import { useAuth } from "../context/AuthContext";
import userApi, { currentSessionGeneration, isCurrentSession } from "../api/userApi";
import { fetchAllPages, LIBRARY_PAGE_SIZE } from "../utils/fetchAllPages";
import { createInflight } from "../utils/inflight";
import { guardedReload, type ReloadOptions } from "../utils/guardedReload";

/** A collection's state plus the server id of each title's row, by `titleKey`. */
export interface CollectionLoad<S> {
  state: S;
  ids: Record<string, number>;
}

interface Options<S, DTO> {
  /** The list endpoint, e.g. `/watched/`. */
  path: string;
  /** Maps the loaded rows. Must be stable (a module-level function). */
  toState: (rows: DTO[]) => CollectionLoad<S>;
  /** The signed-out state. Must be stable (a module-level constant). */
  empty: S;
  /** False: don't load yet. A collection few pages read loads once it turns true. */
  enabled?: boolean;
}

/**
 * The load machinery every library collection hook shares
 * (library-collection-core): the rules below were fixed once per hook, four
 * times over, before they lived here.
 *
 * - The state and a ref that changes together with it, not on render, so a
 *   write queued behind another (a clear, then an add) reads the current
 *   collection before React re-renders.
 * - `isLoading` is derived from the session generation of the last finished
 *   load, so the first render after sign-in is loading, never loaded and empty.
 * - `hasLoaded`: a successful load this session; a failed reload keeps the
 *   state and this, so a page can tell "never loaded" from "reload failed".
 * - Reloads go through `guardedReload`: a write that settles meanwhile
 *   (`writeSeq`, bumped by the inflight's `onSettle`) reruns it, and only the
 *   newest of overlapping reloads applies and ends the loading state.
 * - A response that lands after sign-out belongs to the previous account and
 *   is dropped. A quiet reload (cross-tab sync) keeps the state on failure,
 *   sets no error and doesn't rethrow.
 * - Sign-out resets to `empty`; sign-in loads.
 *
 * Each hook keeps its own writes, built on the returned pieces.
 */
export function useLibraryCollection<S, DTO>({ path, toState, empty, enabled = true }: Options<S, DTO>) {
  const { isAuthenticated } = useAuth();
  const [state, setStateRaw] = useState<S>(empty);
  const [loadedGen, setLoadedGen] = useState<number | null>(null);
  const [reloading, setReloading] = useState(false);
  const isLoading = isAuthenticated && enabled && (reloading || loadedGen !== currentSessionGeneration());
  const [loadedOkGen, setLoadedOkGen] = useState<number | null>(null);
  const hasLoaded = isAuthenticated && loadedOkGen === currentSessionGeneration();
  const [error, setError] = useState<unknown>(null);
  // Bumped as each write settles: a reload that started earlier is rerun.
  const writeSeq = useRef(0);
  // Numbers each reload: only the newest one's result and outcome are applied.
  const reloadSeq = useRef(0);
  const inflight = useRef(createInflight({ onSettle: () => { writeSeq.current += 1; } }));
  const dbIdMap = useRef<Record<string, number>>({});
  const stateRef = useRef(state);
  const setState = useCallback((next: S | ((prev: S) => S)) => {
    stateRef.current = typeof next === "function" ? (next as (prev: S) => S)(stateRef.current) : next;
    setStateRaw(stateRef.current);
  }, []);

  const reload = useCallback(async ({ quiet = false }: ReloadOptions = {}) => {
    if (!isAuthenticated || !enabled) return;
    const gen = currentSessionGeneration();
    if (!quiet) setReloading(true);
    try {
      await guardedReload(
        writeSeq,
        () => fetchAllPages<DTO>(userApi, path, { pageSize: LIBRARY_PAGE_SIZE }),
        (data) => {
          if (!isCurrentSession(gen)) return;
          const loaded = toState(data);
          dbIdMap.current = loaded.ids;
          setState(loaded.state);
          setError(null);
          setLoadedOkGen(gen);
        },
        {
          reloadSeq,
          // Only the newest of overlapping reloads ends the loading state.
          onSettled: () => {
            if (isCurrentSession(gen)) { setReloading(false); setLoadedGen(gen); }
          },
        },
      );
    } catch (err) {
      if (!isCurrentSession(gen)) return;
      // A background reload keeps the state and stays silent (cross-tab-library-sync).
      if (quiet) return;
      // Keep whatever was already loaded; the page decides how to surface it.
      setError(err);
      throw err;
    }
  }, [isAuthenticated, enabled, path, toState, setState]);

  useEffect(() => {
    if (!isAuthenticated) {
      setState(empty);
      dbIdMap.current = {};
      setError(null);
      setReloading(false);
      return;
    }
    reload().catch(() => { /* recorded in `error` */ });
  }, [isAuthenticated, reload, setState, empty]);

  return { isAuthenticated, state, stateRef, setState, dbIdMap, inflight, isLoading, hasLoaded, error, reload };
}
