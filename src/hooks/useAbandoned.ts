import { useEffect, useCallback, useContext, useMemo } from "react";
import { WatchedContext } from "../context/WatchedContext";
import userApi, { currentSessionGeneration, isCurrentSession } from "../api/userApi";
import { useLibraryCollection, type CollectionLoad } from "./useLibraryCollection";
import type { AbandonedEntry, AbandonedEntryDTO, AbandonedInput } from "../types";
import { titleKey } from "../utils/titleKey";
import { mediaLabel } from "../utils/mediaLabel";
import { applySnapshotToRows, type SnapshotFields } from "../utils/librarySnapshot";

const EMPTY: AbandonedEntry[] = [];

function toAbandoned(rows: AbandonedEntryDTO[]): CollectionLoad<AbandonedEntry[]> {
  const ids: Record<string, number> = {};
  const state = rows.map((item): AbandonedEntry => {
    ids[titleKey(item.mediaId, item.mediaType)] = item.id;
    return {
      id: item.mediaId,
      type: item.mediaType,
      title: item.title,
      posterPath: item.posterPath,
      voteAverage: item.voteAverage,
      abandonedAt: item.abandonedAt,
    };
  });
  return { state, ids };
}

/**
 * The "Didn't finish" shelf (did-not-finish): titles started and abandoned.
 * Like the watchlist hook: explicit add/remove through per-title in-flight
 * slots, guarded reloads, session checks and `hasLoaded`.
 *
 * A title is never both watched and on the shelf. The server takes a title off
 * the shelf in the same transaction that marks it watched, so the shelf shown
 * here leaves out every title the watched history holds: a watched add (single,
 * bulk or import) empties it from the shelf at once, without a reload.
 */
export function useAbandoned() {
  // Read directly: tests that render a page without the watched provider
  // still get a shelf (nothing is hidden then).
  const watchedCtx = useContext(WatchedContext);
  // Load, session and ordering rules live in the shared core (library-collection-core).
  const {
    isAuthenticated, state: stored, stateRef: storedRef, setState: setStored,
    dbIdMap, inflight, isLoading, hasLoaded, error, reload,
  } = useLibraryCollection({ path: "/abandoned/", toState: toAbandoned, empty: EMPTY });
  const watchedList = watchedCtx?.watchedList;
  // Most shelves are empty: skip the watched scan, and keep `stored`'s
  // identity when nothing is hidden, so consumers don't re-render.
  const abandoned = useMemo(() => {
    if (stored.length === 0 || !watchedList || watchedList.length === 0) return stored;
    const watched = new Set(watchedList.map((w) => titleKey(w.id, w.type)));
    const shown = stored.filter((a) => !watched.has(titleKey(a.id, a.type)));
    return shown.length === stored.length ? stored : shown;
  }, [stored, watchedList]);

  // A title the watched history gained is gone from the server's shelf (the
  // watched add deleted its row), so drop it here too, not only from view:
  // otherwise unmarking it watched brings back a row the server no longer has.
  useEffect(() => {
    if (abandoned === stored) return;
    const shown = new Set(abandoned.map((a) => titleKey(a.id, a.type)));
    const hidden = new Set<string>();
    for (const a of stored) {
      const k = titleKey(a.id, a.type);
      if (!shown.has(k)) {
        hidden.add(k);
        delete dbIdMap.current[k];
      }
    }
    // Drop only those, from the latest state: a shelf add that landed after
    // this render (setStored updates the ref at once) must survive.
    setStored((prev) => prev.filter((a) => !hidden.has(titleKey(a.id, a.type))));
  }, [abandoned, stored, setStored, dbIdMap]);

  const addRaw = useCallback(async (entry: AbandonedInput) => {
    if (!isAuthenticated) return;
    if (storedRef.current.some((i) => i.id === entry.id && i.type === entry.type)) return;
    // The server refuses a blank title on a single add, and TMDB can give one.
    const title = mediaLabel(entry.title, entry.id);
    const gen = currentSessionGeneration();
    const { data } = await userApi.post<AbandonedEntryDTO>("/abandoned/", {
      mediaId: entry.id,
      mediaType: entry.type,
      title,
      posterPath: entry.posterPath,
      voteAverage: entry.voteAverage,
    });
    if (!isCurrentSession(gen)) return;
    dbIdMap.current[titleKey(entry.id, entry.type)] = data.id;
    setStored((prev) => {
      if (prev.some((i) => i.id === entry.id && i.type === entry.type)) return prev;
      return [{ ...entry, title, abandonedAt: data.abandonedAt }, ...prev];
    });
  }, [isAuthenticated, setStored, dbIdMap, storedRef]);

  const removeRaw = useCallback(async (id: number, type: string) => {
    if (!isAuthenticated) return;
    const dbId = dbIdMap.current[titleKey(id, type)];
    if (dbId == null) return;
    const gen = currentSessionGeneration();
    await userApi.delete(`/abandoned/${dbId}/`);
    if (!isCurrentSession(gen)) return;
    delete dbIdMap.current[titleKey(id, type)];
    setStored((prev) => prev.filter((i) => !(i.id === id && i.type === type)));
  }, [isAuthenticated, setStored, dbIdMap]);

  const add = useCallback((entry: AbandonedInput) =>
    inflight.current.run(titleKey(entry.id, entry.type), () => addRaw(entry), "add"),
  [addRaw, inflight]);

  const remove = useCallback((id: number, type: string) =>
    inflight.current.run(titleKey(id, type), () => removeRaw(id, type), "remove"),
  [removeRaw, inflight]);

  // Refreshed title/poster/score after a detail page's snapshot update
  // succeeded (library-snapshots). The caller checks the session.
  const applySnapshot = useCallback((id: number, type: string, fields: SnapshotFields) => {
    if (!isAuthenticated) return;
    setStored((prev) => applySnapshotToRows(prev, id, type, fields));
  }, [isAuthenticated, setStored]);

  // No toggle: every button runs the add or remove it showed (write-feedback).
  return { abandoned, isLoading, hasLoaded, error, add, remove, reload, applySnapshot };
}
