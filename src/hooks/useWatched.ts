import { useCallback } from "react";
import userApi, { currentSessionGeneration, isCurrentSession } from "../api/userApi";
import { useLibraryCollection, type CollectionLoad } from "./useLibraryCollection";
import type { WatchedEntry, WatchedEntryDTO, WatchedInput } from "../types";
import { titleKey } from "../utils/titleKey";
import { mediaLabel } from "../utils/mediaLabel";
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


/** `entry` placed before the first entry that isn't newer: newest first, and a
 *  new entry ahead of an equal time, like the server's (-watched_at, -id). */
export function insertByWatchedAt(list: WatchedEntry[], entry: WatchedEntry): WatchedEntry[] {
  const at = Date.parse(entry.watchedAt);
  const index = Number.isNaN(at) ? 0 : list.findIndex((i) => !(Date.parse(i.watchedAt) > at));
  if (index === -1) return [...list, entry];
  return [...list.slice(0, index), entry, ...list.slice(index)];
}

const EMPTY: WatchedEntry[] = [];

function toWatched(rows: WatchedEntryDTO[]): CollectionLoad<WatchedEntry[]> {
  const ids: Record<string, number> = {};
  const state = rows.map((item) => {
    ids[titleKey(item.mediaId, item.mediaType)] = item.id;
    return toWatchedEntry(item);
  });
  return { state, ids };
}

export function useWatched() {
  // Load, session and ordering rules live in the shared core (library-collection-core).
  const {
    isAuthenticated, state: watchedList, stateRef: watchedRef, setState: setWatchedList,
    dbIdMap, inflight, isLoading, hasLoaded, error, reload,
  } = useLibraryCollection({ path: "/watched/", toState: toWatched, empty: EMPTY });

  const addRaw = useCallback(async (entry: WatchedInput) => {
    if (!isAuthenticated) return;
    if (watchedRef.current.some((i) => i.id === entry.id && i.type === entry.type)) return;
    // The server refuses a blank title on a single add, and TMDB can give one.
    const title = mediaLabel(entry.title, entry.id);
    const gen = currentSessionGeneration();
    const { data } = await userApi.post<WatchedEntryDTO>("/watched/", {
      mediaId: entry.id,
      mediaType: entry.type,
      title,
      posterPath: entry.posterPath,
      voteAverage: entry.voteAverage,
      runtimeMinutes: entry.runtimeMinutes,
      platform: entry.platform,
      originalLanguage: entry.originalLanguage,
      releaseYear: entry.releaseYear,
      ...(entry.watchedAt ? { watchedAt: entry.watchedAt } : {}),
    });
    if (!isCurrentSession(gen)) return;
    dbIdMap.current[titleKey(entry.id, entry.type)] = data.id;
    setWatchedList((prev) => {
      if (prev.some((i) => i.id === entry.id && i.type === entry.type)) return prev;
      // Placed where the API order (-watched_at, -id) puts it: at the front
      // for a watch logged now (Home's Recently Watched strip takes the first
      // 8), among earlier watches for a past day (watch-date-picker).
      return insertByWatchedAt(prev, { ...entry, title, watchedAt: data.watchedAt, watchedTz: data.watchedTz ?? "" });
    });
  }, [isAuthenticated, setWatchedList, dbIdMap, watchedRef]);

  const removeRaw = useCallback(async (id: number, type: string) => {
    if (!isAuthenticated) return;
    const dbId = dbIdMap.current[titleKey(id, type)];
    if (dbId == null) return;
    const gen = currentSessionGeneration();
    await userApi.delete(`/watched/${dbId}/`);
    if (!isCurrentSession(gen)) return;
    delete dbIdMap.current[titleKey(id, type)];
    setWatchedList((prev) => prev.filter((i) => !(i.id === id && i.type === type)));
  }, [isAuthenticated, setWatchedList, dbIdMap]);

  const isWatched = useCallback((id: number, type: string): boolean =>
    watchedRef.current.some((i) => i.id === id && i.type === type),
  [watchedRef]);

  // Every write for one title shares an in-flight slot: a double-click settles
  // with the first request, and a different action (unmark while the mark is
  // pending) runs after it with its own outcome.
  const add = useCallback((entry: WatchedInput) =>
    inflight.current.run(titleKey(entry.id, entry.type), () => addRaw(entry), "add"),
  [addRaw, inflight]);

  const remove = useCallback((id: number, type: string) =>
    inflight.current.run(titleKey(id, type), () => removeRaw(id, type), "remove"),
  [removeRaw, inflight]);

  const toggle = useCallback((entry: WatchedInput) =>
    inflight.current.run(titleKey(entry.id, entry.type), () =>
      watchedRef.current.some((i) => i.id === entry.id && i.type === entry.type)
        ? removeRaw(entry.id, entry.type)
        : addRaw(entry), "toggle"),
  [removeRaw, addRaw, inflight, watchedRef]);

  // Waits for this collection's pending item writes, and writes started
  // meanwhile wait for it, so the screen follows the order the user acted in.
  const clearAll = useCallback(() => inflight.current.runExclusive(async () => {
    if (!isAuthenticated) return;
    const gen = currentSessionGeneration();
    await userApi.delete("/watched/clear/");
    if (!isCurrentSession(gen)) return;
    dbIdMap.current = {};
    setWatchedList([]);
  }), [isAuthenticated, setWatchedList, dbIdMap, inflight]);

  // Several titles in one request per 500 (library-bulk-actions). Ordered like
  // a clear: waits for pending item writes, and writes started meanwhile wait.
  const removeMany = useCallback((titles: { id: number; type: WatchedEntry["type"] }[]) =>
    inflight.current.runExclusive(() => removeManyTitles("watched", titles, (keys) => {
      keys.forEach((k) => { delete dbIdMap.current[k]; });
      setWatchedList((prev) => prev.filter((i) => !keys.has(titleKey(i.id, i.type))));
    }), removeManyAction(titles)), [setWatchedList, dbIdMap, inflight]);

  // Refreshed title/poster/score after a detail page's snapshot update
  // succeeded (library-snapshots). The caller checks the session; no inflight
  // slot, since a row removed meanwhile just isn't there to update.
  const applySnapshot = useCallback((id: number, type: string, fields: SnapshotFields) => {
    if (!isAuthenticated) return;
    setWatchedList((prev) => applySnapshotToRows(prev, id, type, fields));
  }, [isAuthenticated, setWatchedList]);

  return { watchedList, isLoading, hasLoaded, error, add, remove, isWatched, toggle, clearAll, reload, applySnapshot, removeMany };
}
