import { useState, useEffect, useRef, useCallback, useContext, useMemo } from "react";
import { useAuth } from "../context/AuthContext";
import { WatchedContext } from "../context/WatchedContext";
import userApi, { currentSessionGeneration, isCurrentSession } from "../api/userApi";
import { fetchAllPages, LIBRARY_PAGE_SIZE } from "../utils/fetchAllPages";
import { createInflight } from "../utils/inflight";
import { guardedReload, type ReloadOptions } from "../utils/guardedReload";
import type { AbandonedEntry, AbandonedEntryDTO, AbandonedInput } from "../types";
import { titleKey } from "../utils/titleKey";
import { applySnapshotToRows, type SnapshotFields } from "../utils/librarySnapshot";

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
  const { isAuthenticated } = useAuth();
  // Read directly: tests that render a page without the watched provider
  // still get a shelf (nothing is hidden then).
  const watchedCtx = useContext(WatchedContext);
  const [stored, setStoredState] = useState<AbandonedEntry[]>([]);
  const [loadedGen, setLoadedGen] = useState<number | null>(null);
  const [reloading, setReloading] = useState(false);
  const isLoading = isAuthenticated && (reloading || loadedGen !== currentSessionGeneration());
  const [loadedOkGen, setLoadedOkGen] = useState<number | null>(null);
  const hasLoaded = isAuthenticated && loadedOkGen === currentSessionGeneration();
  const [error, setError] = useState<unknown>(null);
  const writeSeq = useRef(0);
  const reloadSeq = useRef(0);
  const inflight = useRef(createInflight({ onSettle: () => { writeSeq.current += 1; } }));
  const dbIdMap = useRef<Record<string, number>>({});
  const storedRef = useRef(stored);
  const setStored = useCallback((next: AbandonedEntry[] | ((prev: AbandonedEntry[]) => AbandonedEntry[])) => {
    storedRef.current = typeof next === "function" ? next(storedRef.current) : next;
    setStoredState(storedRef.current);
  }, []);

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
    for (const a of stored) {
      const k = titleKey(a.id, a.type);
      if (!shown.has(k)) delete dbIdMap.current[k];
    }
    setStored(abandoned);
  }, [abandoned, stored, setStored]);

  const reload = useCallback(async ({ quiet = false }: ReloadOptions = {}) => {
    if (!isAuthenticated) return;
    const gen = currentSessionGeneration();
    if (!quiet) setReloading(true);
    try {
      await guardedReload(
        writeSeq,
        () => fetchAllPages<AbandonedEntryDTO>(userApi, "/abandoned/", { pageSize: LIBRARY_PAGE_SIZE }),
        (data) => {
          if (!isCurrentSession(gen)) return;
          const map: Record<string, number> = {};
          const entries: AbandonedEntry[] = data.map((item) => {
            map[titleKey(item.mediaId, item.mediaType)] = item.id;
            return {
              id: item.mediaId,
              type: item.mediaType,
              title: item.title,
              posterPath: item.posterPath,
              voteAverage: item.voteAverage,
              abandonedAt: item.abandonedAt,
            };
          });
          dbIdMap.current = map;
          setStored(entries);
          setError(null);
          setLoadedOkGen(gen);
        },
        {
          reloadSeq,
          onSettled: () => {
            if (isCurrentSession(gen)) { setReloading(false); setLoadedGen(gen); }
          },
        },
      );
    } catch (err) {
      if (!isCurrentSession(gen)) return;
      // A background reload keeps the list and stays silent (cross-tab-library-sync).
      if (quiet) return;
      setError(err);
      throw err;
    }
  }, [isAuthenticated, setStored]);

  useEffect(() => {
    if (!isAuthenticated) {
      setStored([]);
      dbIdMap.current = {};
      setError(null);
      setReloading(false);
      return;
    }
    reload().catch(() => { /* recorded in `error` */ });
  }, [isAuthenticated, reload, setStored]);

  const addRaw = useCallback(async (entry: AbandonedInput) => {
    if (!isAuthenticated) return;
    if (storedRef.current.some((i) => i.id === entry.id && i.type === entry.type)) return;
    const gen = currentSessionGeneration();
    const { data } = await userApi.post<AbandonedEntryDTO>("/abandoned/", {
      mediaId: entry.id,
      mediaType: entry.type,
      title: entry.title,
      posterPath: entry.posterPath,
      voteAverage: entry.voteAverage,
    });
    if (!isCurrentSession(gen)) return;
    dbIdMap.current[titleKey(entry.id, entry.type)] = data.id;
    setStored((prev) => {
      if (prev.some((i) => i.id === entry.id && i.type === entry.type)) return prev;
      return [{ ...entry, abandonedAt: data.abandonedAt }, ...prev];
    });
  }, [isAuthenticated, setStored]);

  const removeRaw = useCallback(async (id: number, type: string) => {
    if (!isAuthenticated) return;
    const dbId = dbIdMap.current[titleKey(id, type)];
    if (dbId == null) return;
    const gen = currentSessionGeneration();
    await userApi.delete(`/abandoned/${dbId}/`);
    if (!isCurrentSession(gen)) return;
    delete dbIdMap.current[titleKey(id, type)];
    setStored((prev) => prev.filter((i) => !(i.id === id && i.type === type)));
  }, [isAuthenticated, setStored]);

  const add = useCallback((entry: AbandonedInput) =>
    inflight.current.run(titleKey(entry.id, entry.type), () => addRaw(entry), "add"),
  [addRaw]);

  const remove = useCallback((id: number, type: string) =>
    inflight.current.run(titleKey(id, type), () => removeRaw(id, type), "remove"),
  [removeRaw]);

  // Refreshed title/poster/score after a detail page's snapshot update
  // succeeded (library-snapshots). The caller checks the session.
  const applySnapshot = useCallback((id: number, type: string, fields: SnapshotFields) => {
    if (!isAuthenticated) return;
    setStored((prev) => applySnapshotToRows(prev, id, type, fields));
  }, [isAuthenticated, setStored]);

  // No toggle: every button runs the add or remove it showed (write-feedback).
  return { abandoned, isLoading, hasLoaded, error, add, remove, reload, applySnapshot };
}
