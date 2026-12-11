import { useState, useEffect, useRef, useCallback } from "react";
import { useAuth } from "../context/AuthContext";
import userApi, { currentSessionGeneration, isCurrentSession } from "../api/userApi";
import { fetchAllPages, LIBRARY_PAGE_SIZE } from "../utils/fetchAllPages";
import { createInflight } from "../utils/inflight";
import { guardedReload, type ReloadOptions } from "../utils/guardedReload";
import type { WatchedEntry, WatchedEntryDTO, WatchedInput } from "../types";
import { titleKey } from "../utils/titleKey";
import { applySnapshotToRows, type SnapshotFields } from "../utils/librarySnapshot";
import { removeManyAction, removeManyTitles } from "../utils/removeMany";

/** The app's entry for one API row. `satisfies Required<WatchedEntry>`
 *  makes leaving out any WatchedEntry field a type error: one was dropped
 *  silently before (backlog item 63). */
function toWatchedEntry(item: WatchedEntryDTO): WatchedEntry {
  return {
    id: item.mediaId,
    type: item.mediaType,
    title: item.title,
    posterPath: item.posterPath,
    voteAverage: item.voteAverage,
    watchedAt: item.watchedAt,
    watchedTz: item.watchedTz ?? "",
    runtimeMinutes: item.runtimeMinutes ?? null,
    platform: item.platform ?? null,
    originalLanguage: item.originalLanguage,
    releaseYear: item.releaseYear,
  } satisfies Required<WatchedEntry>;
}


export function useWatched() {
  const { isAuthenticated } = useAuth();
  const [watchedList, setWatchedListState] = useState<WatchedEntry[]>([]);
  // The session generation of the last finished load. Until it's this
  // session's, the collection is loading, so the first render after sign-in
  // never reads as loaded and empty.
  const [loadedGen, setLoadedGen] = useState<number | null>(null);
  const [reloading, setReloading] = useState(false);
  const isLoading = isAuthenticated && (reloading || loadedGen !== currentSessionGeneration());
  // The session generation of the last successful load. A failed reload after
  // one keeps the list (and this), so a page can tell "never loaded" apart
  // from "the last reload failed".
  const [loadedOkGen, setLoadedOkGen] = useState<number | null>(null);
  const hasLoaded = isAuthenticated && loadedOkGen === currentSessionGeneration();
  const [error, setError] = useState<unknown>(null);
  // Bumped as each write settles: a reload that started earlier is rerun.
  const writeSeq = useRef(0);
  // Numbers each reload: only the newest one's result and outcome are applied.
  const reloadSeq = useRef(0);
  const inflight = useRef(createInflight({ onSettle: () => { writeSeq.current += 1; } }));
  const dbIdMap = useRef<Record<string, number>>({});
  const watchedRef = useRef(watchedList);
  // Writes can run queued behind one another (a clear, then an add) before
  // React re-renders, so the ref changes together with the state, not on render.
  const setWatchedList = useCallback((next: WatchedEntry[] | ((prev: WatchedEntry[]) => WatchedEntry[])) => {
    watchedRef.current = typeof next === "function" ? next(watchedRef.current) : next;
    setWatchedListState(watchedRef.current);
  }, []);

  const reload = useCallback(async ({ quiet = false }: ReloadOptions = {}) => {
    if (!isAuthenticated) return;
    // A response that lands after sign-out belongs to the previous account.
    const gen = currentSessionGeneration();
    if (!quiet) setReloading(true);
    try {
      await guardedReload(
        writeSeq,
        () => fetchAllPages<WatchedEntryDTO>(userApi, "/watched/", { pageSize: LIBRARY_PAGE_SIZE }),
        (data) => {
          if (!isCurrentSession(gen)) return;
          const map: Record<string, number> = {};
          const entries = data.map((item) => {
            map[titleKey(item.mediaId, item.mediaType)] = item.id;
            return toWatchedEntry(item);
          });
          dbIdMap.current = map;
          setWatchedList(entries);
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
  }, [isAuthenticated, setWatchedList]);

  useEffect(() => {
    if (!isAuthenticated) {
      setWatchedList([]);
      dbIdMap.current = {};
      setError(null);
      setReloading(false);
      return;
    }
    reload().catch(() => { /* recorded in `error` */ });
  }, [isAuthenticated, reload, setWatchedList]);

  const addRaw = useCallback(async (entry: WatchedInput) => {
    if (!isAuthenticated) return;
    if (watchedRef.current.some((i) => i.id === entry.id && i.type === entry.type)) return;
    const gen = currentSessionGeneration();
    const { data } = await userApi.post<WatchedEntryDTO>("/watched/", {
      mediaId: entry.id,
      mediaType: entry.type,
      title: entry.title,
      posterPath: entry.posterPath,
      voteAverage: entry.voteAverage,
      runtimeMinutes: entry.runtimeMinutes,
      platform: entry.platform,
      originalLanguage: entry.originalLanguage,
      releaseYear: entry.releaseYear,
    });
    if (!isCurrentSession(gen)) return;
    dbIdMap.current[titleKey(entry.id, entry.type)] = data.id;
    setWatchedList((prev) => {
      if (prev.some((i) => i.id === entry.id && i.type === entry.type)) return prev;
      // Newest first, matching the API order (-watched_at) — Home's Recently
      // Watched strip takes the first 8.
      return [{ ...entry, watchedAt: data.watchedAt, watchedTz: data.watchedTz ?? "" }, ...prev];
    });
  }, [isAuthenticated, setWatchedList]);

  const removeRaw = useCallback(async (id: number, type: string) => {
    if (!isAuthenticated) return;
    const dbId = dbIdMap.current[titleKey(id, type)];
    if (dbId == null) return;
    const gen = currentSessionGeneration();
    await userApi.delete(`/watched/${dbId}/`);
    if (!isCurrentSession(gen)) return;
    delete dbIdMap.current[titleKey(id, type)];
    setWatchedList((prev) => prev.filter((i) => !(i.id === id && i.type === type)));
  }, [isAuthenticated, setWatchedList]);

  const isWatched = useCallback((id: number, type: string): boolean =>
    watchedRef.current.some((i) => i.id === id && i.type === type),
  []);

  // Every write for one title shares an in-flight slot: a double-click settles
  // with the first request, and a different action (unmark while the mark is
  // pending) runs after it with its own outcome.
  const add = useCallback((entry: WatchedInput) =>
    inflight.current.run(titleKey(entry.id, entry.type), () => addRaw(entry), "add"),
  [addRaw]);

  const remove = useCallback((id: number, type: string) =>
    inflight.current.run(titleKey(id, type), () => removeRaw(id, type), "remove"),
  [removeRaw]);

  const toggle = useCallback((entry: WatchedInput) =>
    inflight.current.run(titleKey(entry.id, entry.type), () =>
      watchedRef.current.some((i) => i.id === entry.id && i.type === entry.type)
        ? removeRaw(entry.id, entry.type)
        : addRaw(entry), "toggle"),
  [removeRaw, addRaw]);

  // Waits for this collection's pending item writes, and writes started
  // meanwhile wait for it, so the screen follows the order the user acted in.
  const clearAll = useCallback(() => inflight.current.runExclusive(async () => {
    if (!isAuthenticated) return;
    const gen = currentSessionGeneration();
    await userApi.delete("/watched/clear/");
    if (!isCurrentSession(gen)) return;
    dbIdMap.current = {};
    setWatchedList([]);
  }), [isAuthenticated, setWatchedList]);

  // Several titles in one request per 500 (library-bulk-actions). Ordered like
  // a clear: waits for pending item writes, and writes started meanwhile wait.
  const removeMany = useCallback((titles: { id: number; type: WatchedEntry["type"] }[]) =>
    inflight.current.runExclusive(() => removeManyTitles("watched", titles, (keys) => {
      keys.forEach((k) => { delete dbIdMap.current[k]; });
      setWatchedList((prev) => prev.filter((i) => !keys.has(titleKey(i.id, i.type))));
    }), removeManyAction(titles)), [setWatchedList]);

  // Refreshed title/poster/score after a detail page's snapshot update
  // succeeded (library-snapshots). The caller checks the session; no inflight
  // slot, since a row removed meanwhile just isn't there to update.
  const applySnapshot = useCallback((id: number, type: string, fields: SnapshotFields) => {
    if (!isAuthenticated) return;
    setWatchedList((prev) => applySnapshotToRows(prev, id, type, fields));
  }, [isAuthenticated, setWatchedList]);

  return { watchedList, isLoading, hasLoaded, error, add, remove, isWatched, toggle, clearAll, reload, applySnapshot, removeMany };
}
