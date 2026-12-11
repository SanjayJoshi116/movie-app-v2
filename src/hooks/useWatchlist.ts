import { useState, useEffect, useRef, useCallback } from "react";
import { useAuth } from "../context/AuthContext";
import userApi, { currentSessionGeneration, isCurrentSession } from "../api/userApi";
import { fetchAllPages, LIBRARY_PAGE_SIZE } from "../utils/fetchAllPages";
import { createInflight } from "../utils/inflight";
import { guardedReload, type ReloadOptions } from "../utils/guardedReload";
import type { WatchlistEntry, WatchlistEntryDTO, WatchlistInput } from "../types";
import { titleKey } from "../utils/titleKey";
import { applySnapshotToRows, type SnapshotFields } from "../utils/librarySnapshot";
import { removeManyAction, removeManyTitles } from "../utils/removeMany";


export function useWatchlist() {
  const { isAuthenticated } = useAuth();
  const [watchlist, setWatchlistState] = useState<WatchlistEntry[]>([]);
  // The session generation of the last finished load. Until it's this
  // session's, the collection is loading, so the first render after sign-in
  // never reads as loaded and empty.
  const [loadedGen, setLoadedGen] = useState<number | null>(null);
  const [reloading, setReloading] = useState(false);
  const isLoading = isAuthenticated && (reloading || loadedGen !== currentSessionGeneration());
  // The session generation of the last successful load (as in useWatched): a
  // failed reload after one keeps the list, and this.
  const [loadedOkGen, setLoadedOkGen] = useState<number | null>(null);
  const hasLoaded = isAuthenticated && loadedOkGen === currentSessionGeneration();
  const [error, setError] = useState<unknown>(null);
  // Bumped as each write settles: a reload that started earlier is rerun.
  const writeSeq = useRef(0);
  // Numbers each reload: only the newest one's result and outcome are applied.
  const reloadSeq = useRef(0);
  const inflight = useRef(createInflight({ onSettle: () => { writeSeq.current += 1; } }));
  const dbIdMap = useRef<Record<string, number>>({});
  const watchlistRef = useRef(watchlist);
  // Writes can run queued behind one another (a clear, then an add) before
  // React re-renders, so the ref changes together with the state, not on render.
  const setWatchlist = useCallback((next: WatchlistEntry[] | ((prev: WatchlistEntry[]) => WatchlistEntry[])) => {
    watchlistRef.current = typeof next === "function" ? next(watchlistRef.current) : next;
    setWatchlistState(watchlistRef.current);
  }, []);

  const reload = useCallback(async ({ quiet = false }: ReloadOptions = {}) => {
    if (!isAuthenticated) return;
    // A response that lands after sign-out belongs to the previous account.
    const gen = currentSessionGeneration();
    if (!quiet) setReloading(true);
    try {
      await guardedReload(
        writeSeq,
        () => fetchAllPages<WatchlistEntryDTO>(userApi, "/watchlist/", { pageSize: LIBRARY_PAGE_SIZE }),
        (data) => {
          if (!isCurrentSession(gen)) return;
          const map: Record<string, number> = {};
          const entries: WatchlistEntry[] = data.map((item) => {
            map[titleKey(item.mediaId, item.mediaType)] = item.id;
            return {
              id: item.mediaId,
              type: item.mediaType,
              title: item.title,
              posterPath: item.posterPath,
              voteAverage: item.voteAverage,
              addedAt: item.addedAt,
              pinnedAt: item.pinnedAt ?? null,
            };
          });
          dbIdMap.current = map;
          setWatchlist(entries);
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
      // A background reload keeps the list and stays silent (cross-tab-library-sync).
      if (quiet) return;
      // Keep whatever was already loaded; the page decides how to surface it.
      setError(err);
      throw err;
    }
  }, [isAuthenticated, setWatchlist]);

  useEffect(() => {
    if (!isAuthenticated) {
      setWatchlist([]);
      dbIdMap.current = {};
      setError(null);
      setReloading(false);
      return;
    }
    reload().catch(() => { /* recorded in `error` */ });
  }, [isAuthenticated, reload, setWatchlist]);

  const addRaw = useCallback(async (entry: WatchlistInput) => {
    if (!isAuthenticated) return;
    if (watchlistRef.current.some((i) => i.id === entry.id && i.type === entry.type)) return;
    const gen = currentSessionGeneration();
    const { data } = await userApi.post<WatchlistEntryDTO>("/watchlist/", {
      mediaId: entry.id,
      mediaType: entry.type,
      title: entry.title,
      posterPath: entry.posterPath,
      voteAverage: entry.voteAverage,
    });
    if (!isCurrentSession(gen)) return;
    dbIdMap.current[titleKey(entry.id, entry.type)] = data.id;
    setWatchlist((prev) => {
      if (prev.some((i) => i.id === entry.id && i.type === entry.type)) return prev;
      return [...prev, { ...entry, addedAt: data.addedAt, pinnedAt: data.pinnedAt ?? null }];
    });
  }, [isAuthenticated, setWatchlist]);

  const removeRaw = useCallback(async (id: number, type: string) => {
    if (!isAuthenticated) return;
    const dbId = dbIdMap.current[titleKey(id, type)];
    if (dbId == null) return;
    const gen = currentSessionGeneration();
    await userApi.delete(`/watchlist/${dbId}/`);
    if (!isCurrentSession(gen)) return;
    delete dbIdMap.current[titleKey(id, type)];
    setWatchlist((prev) => prev.filter((i) => !(i.id === id && i.type === type)));
  }, [isAuthenticated, setWatchlist]);

  // Waits for this collection's pending item writes, and writes started
  // meanwhile wait for it, so the screen follows the order the user acted in.
  const clearAll = useCallback(() => inflight.current.runExclusive(async () => {
    if (!isAuthenticated) return;
    const gen = currentSessionGeneration();
    await userApi.delete("/watchlist/clear/");
    if (!isCurrentSession(gen)) return;
    dbIdMap.current = {};
    setWatchlist([]);
  }), [isAuthenticated, setWatchlist]);

  const isIn = useCallback((id: number, type: string): boolean =>
    watchlistRef.current.some((i) => i.id === id && i.type === type),
  []);

  // Every write for one title shares an in-flight slot: a double-click settles
  // with the first request, and a different action (unmark while the mark is
  // pending) runs after it with its own outcome.
  const add = useCallback((entry: WatchlistInput) =>
    inflight.current.run(titleKey(entry.id, entry.type), () => addRaw(entry), "add"),
  [addRaw]);

  const remove = useCallback((id: number, type: string) =>
    inflight.current.run(titleKey(id, type), () => removeRaw(id, type), "remove"),
  [removeRaw]);

  // watchlist-pins: shown only after the server accepted it (a full pin set
  // is a 400 naming the limit). Shares the title's slot, so a pin queues
  // behind a pending remove and reports its own outcome.
  const setPinned = useCallback((id: number, type: string, pinned: boolean) =>
    inflight.current.run(titleKey(id, type), async () => {
      if (!isAuthenticated) return;
      const dbId = dbIdMap.current[titleKey(id, type)];
      if (dbId == null) return;
      const gen = currentSessionGeneration();
      const { data } = await userApi.patch<WatchlistEntryDTO>(`/watchlist/${dbId}/`, { pinned });
      if (!isCurrentSession(gen)) return;
      setWatchlist((prev) => prev.map((i) => (
        i.id === id && i.type === type ? { ...i, pinnedAt: data.pinnedAt ?? null } : i
      )));
    }, pinned ? "pin" : "unpin"),
  [isAuthenticated, setWatchlist]);

  // Several titles in one request per 500 (library-bulk-actions). Ordered like
  // a clear: waits for pending item writes, and writes started meanwhile wait.
  const removeMany = useCallback((titles: { id: number; type: WatchlistEntry["type"] }[]) =>
    inflight.current.runExclusive(() => removeManyTitles("watchlist", titles, (keys) => {
      keys.forEach((k) => { delete dbIdMap.current[k]; });
      setWatchlist((prev) => prev.filter((i) => !keys.has(titleKey(i.id, i.type))));
    }), removeManyAction(titles)), [setWatchlist]);

  // Refreshed title/poster/score after a detail page's snapshot update
  // succeeded (library-snapshots). The caller checks the session; no inflight
  // slot, since a row removed meanwhile just isn't there to update.
  const applySnapshot = useCallback((id: number, type: string, fields: SnapshotFields) => {
    if (!isAuthenticated) return;
    setWatchlist((prev) => applySnapshotToRows(prev, id, type, fields));
  }, [isAuthenticated, setWatchlist]);

  // No toggle: every button runs the add or remove it showed (write-feedback).
  return {
    watchlist, isLoading, hasLoaded, error, add, remove, clearAll, isIn, reload, applySnapshot, removeMany, setPinned,
  };
}
