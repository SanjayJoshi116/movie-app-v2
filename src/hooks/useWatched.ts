import { useCallback } from "react";
import userApi, { currentSessionGeneration, isCurrentSession } from "../api/userApi";
import { useLibraryCollection, type CollectionLoad } from "./useLibraryCollection";
import type { WatchedEntry, WatchedEntryDTO, WatchedInput } from "../types";
import { titleKey } from "../utils/titleKey";
import { mediaLabel } from "../utils/mediaLabel";
import { applySnapshotToRows, type SnapshotFields } from "../utils/librarySnapshot";
import { removeManyAction, removeManyTitles } from "../utils/removeMany";
import { restoreEntry } from "../utils/restoreEntry";
import { insertNewestFirst } from "../utils/insertNewestFirst";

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
      return insertNewestFirst(
        prev, { ...entry, title, watchedAt: data.watchedAt, watchedTz: data.watchedTz ?? "" }, (i) => i.watchedAt,
      );
    });
  }, [isAuthenticated, setWatchedList, dbIdMap, watchedRef]);

  // Resolves with the entry it removed, for Undo, or undefined when nothing
  // of this session's was removed.
  const removeRaw = useCallback(async (id: number, type: string): Promise<WatchedEntry | undefined> => {
    if (!isAuthenticated) return undefined;
    const dbId = dbIdMap.current[titleKey(id, type)];
    if (dbId == null) return undefined;
    const removed = watchedRef.current.find((i) => i.id === id && i.type === type);
    const gen = currentSessionGeneration();
    await userApi.delete(`/watched/${dbId}/`);
    if (!isCurrentSession(gen)) return undefined;
    delete dbIdMap.current[titleKey(id, type)];
    setWatchedList((prev) => prev.filter((i) => !(i.id === id && i.type === type)));
    return removed;
  }, [isAuthenticated, setWatchedList, dbIdMap, watchedRef]);

  // undo-removals: puts a removed entry back as it was. One added again
  // meanwhile wins, here and on the server.
  const restoreRaw = useCallback(async (entry: WatchedEntry) => {
    if (!isAuthenticated) return;
    if (watchedRef.current.some((i) => i.id === entry.id && i.type === entry.type)) return;
    const gen = currentSessionGeneration();
    const { id } = await restoreEntry("watched", {
      mediaId: entry.id,
      mediaType: entry.type,
      title: entry.title,
      posterPath: entry.posterPath,
      voteAverage: entry.voteAverage,
      watchedAt: entry.watchedAt,
      watchedTz: entry.watchedTz,
      runtimeMinutes: entry.runtimeMinutes,
      platform: entry.platform,
    });
    if (!isCurrentSession(gen)) return;
    // Already back (another tab or device): only a reload knows its row.
    if (id === null) { await reload({ quiet: true }); return; }
    dbIdMap.current[titleKey(entry.id, entry.type)] = id;
    setWatchedList((prev) => (
      prev.some((i) => i.id === entry.id && i.type === entry.type) ? prev : insertNewestFirst(prev, entry, (i) => i.watchedAt)
    ));
  }, [isAuthenticated, setWatchedList, dbIdMap, watchedRef, reload]);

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

  const restore = useCallback((entry: WatchedEntry) =>
    inflight.current.run(titleKey(entry.id, entry.type), () => restoreRaw(entry), "restore"),
  [restoreRaw, inflight]);

  const toggle = useCallback((entry: WatchedInput) =>
    inflight.current.run(titleKey(entry.id, entry.type), async () => {
      if (watchedRef.current.some((i) => i.id === entry.id && i.type === entry.type)) await removeRaw(entry.id, entry.type);
      else await addRaw(entry);
    }, "toggle"),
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

  return { watchedList, isLoading, hasLoaded, error, add, remove, restore, isWatched, toggle, clearAll, reload, applySnapshot, removeMany };
}
