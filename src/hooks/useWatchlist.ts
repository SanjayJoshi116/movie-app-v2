import { useCallback } from "react";
import userApi, { currentSessionGeneration, isCurrentSession } from "../api/userApi";
import { useLibraryCollection, type CollectionLoad } from "./useLibraryCollection";
import type { WatchlistEntry, WatchlistEntryDTO, WatchlistInput } from "../types";
import { titleKey } from "../utils/titleKey";
import { EntryGoneError } from "../utils/entryGone";
import { mediaLabel } from "../utils/mediaLabel";
import { applySnapshotToRows, type SnapshotFields } from "../utils/librarySnapshot";
import { removeManyAction, removeManyTitles } from "../utils/removeMany";
import { restoreEntry } from "../utils/restoreEntry";
import { insertNewestFirst } from "../utils/insertNewestFirst";


const EMPTY: WatchlistEntry[] = [];

function toWatchlist(rows: WatchlistEntryDTO[]): CollectionLoad<WatchlistEntry[]> {
  const ids: Record<string, number> = {};
  const state = rows.map((item): WatchlistEntry => {
    ids[titleKey(item.mediaId, item.mediaType)] = item.id;
    return {
      id: item.mediaId,
      type: item.mediaType,
      title: item.title,
      posterPath: item.posterPath,
      voteAverage: item.voteAverage,
      addedAt: item.addedAt,
      pinnedAt: item.pinnedAt ?? null,
      note: item.note ?? "",
    };
  });
  return { state, ids };
}

export function useWatchlist() {
  // Load, session and ordering rules live in the shared core (library-collection-core).
  const {
    isAuthenticated, state: watchlist, stateRef: watchlistRef, setState: setWatchlist,
    dbIdMap, inflight, isLoading, hasLoaded, error, reload,
  } = useLibraryCollection({ path: "/watchlist/", toState: toWatchlist, empty: EMPTY });

  const addRaw = useCallback(async (entry: WatchlistInput) => {
    if (!isAuthenticated) return;
    if (watchlistRef.current.some((i) => i.id === entry.id && i.type === entry.type)) return;
    // The server refuses a blank title on a single add, and TMDB can give one.
    const title = mediaLabel(entry.title, entry.id);
    const gen = currentSessionGeneration();
    const { data } = await userApi.post<WatchlistEntryDTO>("/watchlist/", {
      mediaId: entry.id,
      mediaType: entry.type,
      title,
      posterPath: entry.posterPath,
      voteAverage: entry.voteAverage,
    });
    if (!isCurrentSession(gen)) return;
    dbIdMap.current[titleKey(entry.id, entry.type)] = data.id;
    setWatchlist((prev) => {
      if (prev.some((i) => i.id === entry.id && i.type === entry.type)) return prev;
      return [...prev, { ...entry, title, addedAt: data.addedAt, pinnedAt: data.pinnedAt ?? null }];
    });
  }, [isAuthenticated, setWatchlist, dbIdMap, watchlistRef]);

  // Resolves with the entry it removed, for Undo, or undefined when nothing
  // of this session's was removed.
  const removeRaw = useCallback(async (id: number, type: string): Promise<WatchlistEntry | undefined> => {
    if (!isAuthenticated) return undefined;
    const dbId = dbIdMap.current[titleKey(id, type)];
    if (dbId == null) return undefined;
    const removed = watchlistRef.current.find((i) => i.id === id && i.type === type);
    const gen = currentSessionGeneration();
    await userApi.delete(`/watchlist/${dbId}/`);
    if (!isCurrentSession(gen)) return undefined;
    delete dbIdMap.current[titleKey(id, type)];
    setWatchlist((prev) => prev.filter((i) => !(i.id === id && i.type === type)));
    return removed;
  }, [isAuthenticated, setWatchlist, dbIdMap, watchlistRef]);

  // undo-removals: puts a removed entry back with its added date and pin. One
  // added again meanwhile wins, here and on the server. Resolves with whether
  // the pin was left out because the pin limit filled up.
  const restoreRaw = useCallback(async (entry: WatchlistEntry): Promise<boolean> => {
    if (!isAuthenticated) return false;
    if (watchlistRef.current.some((i) => i.id === entry.id && i.type === entry.type)) return false;
    const gen = currentSessionGeneration();
    const { id, pinDropped } = await restoreEntry("watchlist", {
      mediaId: entry.id,
      mediaType: entry.type,
      title: entry.title,
      posterPath: entry.posterPath,
      voteAverage: entry.voteAverage,
      addedAt: entry.addedAt,
      ...(entry.pinnedAt ? { pinnedAt: entry.pinnedAt } : {}),
      ...(entry.note ? { note: entry.note } : {}),
    });
    if (!isCurrentSession(gen)) return false;
    // Already back (another tab or device): only a reload knows its row.
    if (id === null) { await reload({ quiet: true }); return false; }
    dbIdMap.current[titleKey(entry.id, entry.type)] = id;
    setWatchlist((prev) => (
      prev.some((i) => i.id === entry.id && i.type === entry.type)
        ? prev
        : insertNewestFirst(prev, pinDropped ? { ...entry, pinnedAt: null } : entry, (i) => i.addedAt)
    ));
    return pinDropped;
  }, [isAuthenticated, setWatchlist, dbIdMap, watchlistRef, reload]);

  // Waits for this collection's pending item writes, and writes started
  // meanwhile wait for it, so the screen follows the order the user acted in.
  const clearAll = useCallback(() => inflight.current.runExclusive(async () => {
    if (!isAuthenticated) return;
    const gen = currentSessionGeneration();
    await userApi.delete("/watchlist/clear/");
    if (!isCurrentSession(gen)) return;
    dbIdMap.current = {};
    setWatchlist([]);
  }), [isAuthenticated, setWatchlist, dbIdMap, inflight]);

  const isIn = useCallback((id: number, type: string): boolean =>
    watchlistRef.current.some((i) => i.id === id && i.type === type),
  [watchlistRef]);

  // Every write for one title shares an in-flight slot: a double-click settles
  // with the first request, and a different action (unmark while the mark is
  // pending) runs after it with its own outcome.
  const add = useCallback((entry: WatchlistInput) =>
    inflight.current.run(titleKey(entry.id, entry.type), () => addRaw(entry), "add"),
  [addRaw, inflight]);

  const remove = useCallback((id: number, type: string) =>
    inflight.current.run(titleKey(id, type), () => removeRaw(id, type), "remove"),
  [removeRaw, inflight]);

  const restore = useCallback((entry: WatchlistEntry) =>
    inflight.current.run(titleKey(entry.id, entry.type), () => restoreRaw(entry), "restore"),
  [restoreRaw, inflight]);

  // A pin or a note (watchlist-pins, item-notes): shown only after the server
  // accepted it (a full pin set or a too-long note is a 400). Shares the
  // title's slot, so it queues behind a pending remove and reports its own
  // outcome. A note for an entry removed meanwhile rejects with
  // `EntryGoneError`, so its dialog doesn't report a save; a pin just skips.
  const patchEntry = useCallback((
    id: number, type: string, body: { pinned: boolean } | { note: string },
    apply: (entry: WatchlistEntry, data: WatchlistEntryDTO) => WatchlistEntry, action: string,
  ) =>
    inflight.current.run(titleKey(id, type), async () => {
      if (!isAuthenticated) return;
      const dbId = dbIdMap.current[titleKey(id, type)];
      if (dbId == null) {
        if ("note" in body) throw new EntryGoneError("watchlist");
        return;
      }
      const gen = currentSessionGeneration();
      const { data } = await userApi.patch<WatchlistEntryDTO>(`/watchlist/${dbId}/`, body);
      if (!isCurrentSession(gen)) return;
      setWatchlist((prev) => prev.map((i) => (i.id === id && i.type === type ? apply(i, data) : i)));
    }, action),
  [isAuthenticated, setWatchlist, dbIdMap, inflight]);

  const setPinned = useCallback((id: number, type: string, pinned: boolean) =>
    patchEntry(id, type, { pinned }, (i, data) => ({ ...i, pinnedAt: data.pinnedAt ?? null }), pinned ? "pin" : "unpin"),
  [patchEntry]);

  const setNote = useCallback((id: number, type: string, note: string) =>
    patchEntry(id, type, { note }, (i, data) => ({ ...i, note: data.note }), "note"),
  [patchEntry]);

  // Several titles in one request per 500 (library-bulk-actions). Ordered like
  // a clear: waits for pending item writes, and writes started meanwhile wait.
  const removeMany = useCallback((titles: { id: number; type: WatchlistEntry["type"] }[]) =>
    inflight.current.runExclusive(() => removeManyTitles("watchlist", titles, (keys) => {
      keys.forEach((k) => { delete dbIdMap.current[k]; });
      setWatchlist((prev) => prev.filter((i) => !keys.has(titleKey(i.id, i.type))));
    }), removeManyAction(titles)), [setWatchlist, dbIdMap, inflight]);

  // Refreshed title/poster/score after a detail page's snapshot update
  // succeeded (library-snapshots). The caller checks the session; no inflight
  // slot, since a row removed meanwhile just isn't there to update.
  const applySnapshot = useCallback((id: number, type: string, fields: SnapshotFields) => {
    if (!isAuthenticated) return;
    setWatchlist((prev) => applySnapshotToRows(prev, id, type, fields));
  }, [isAuthenticated, setWatchlist]);

  // No toggle: every button runs the add or remove it showed (write-feedback).
  return {
    watchlist, isLoading, hasLoaded, error, add, remove, restore, clearAll, isIn, reload, applySnapshot, removeMany, setPinned,
    setNote,
  };
}
