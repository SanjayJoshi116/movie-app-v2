import { useState, useEffect, useCallback, useRef } from "react";
import { useAuth } from "../context/AuthContext";
import userApi, { currentSessionGeneration, isCurrentSession } from "../api/userApi";
import { fetchAllPages } from "../utils/fetchAllPages";
import { createInflight } from "../utils/inflight";
import { guardedReload, type ReloadOptions } from "../utils/guardedReload";
import type { UserList, UserListDTO, UserListItemDTO, WatchlistInput } from "../types";
import { titleKey } from "../utils/titleKey";
import { EntryGoneError } from "../utils/entryGone";
import { mediaLabel } from "../utils/mediaLabel";
import { applySnapshotToRows, type SnapshotFields } from "../utils/librarySnapshot";
import { removeManyAction, removeManyTitles } from "../utils/removeMany";

function mapList(l: UserListDTO): UserList {
  return {
    id: l.id,
    name: l.name,
    description: l.description,
    createdAt: l.createdAt,
    ranked: l.ranked === true,
    items: l.items.map((i) => ({
      id: i.mediaId,
      type: i.mediaType,
      title: i.title,
      posterPath: i.posterPath,
      voteAverage: i.voteAverage,
      addedAt: i.addedAt,
      note: i.note ?? "",
      position: i.position ?? null,
      _itemId: i.id,
    })),
  };
}

/** The list without the items `gone` matches; a ranked one closes the gaps, as the server does. */
function withoutItems(list: UserList, gone: (item: UserList["items"][number]) => boolean): UserList {
  const kept = list.items.filter((i) => !gone(i));
  return { ...list, items: list.ranked ? kept.map((i, index) => ({ ...i, position: index + 1 })) : kept };
}

/** The server id of a title's row in a list, if it is there. */
function serverItemId(lists: UserList[], listId: number, itemId: number, type: string): number | undefined {
  const list = lists.find((l) => l.id === listId);
  return (list?.items.find((i) => i.id === itemId && i.type === type) as { _itemId?: number } | undefined)?._itemId;
}

export function useLists() {
  const { isAuthenticated } = useAuth();
  const [lists, setListsState] = useState<UserList[]>([]);
  // The session generation of the last finished load. Until it's this
  // session's, lists are loading, so the first render after sign-in never
  // reads as loaded and empty.
  const [loadedGen, setLoadedGen] = useState<number | null>(null);
  const [reloading, setReloading] = useState(false);
  const isLoading = isAuthenticated && (reloading || loadedGen !== currentSessionGeneration());
  const [error, setError] = useState<unknown>(null);
  // Bumped as each write settles: a reload that started earlier is rerun.
  const writeSeq = useRef(0);
  // Numbers each reload: only the newest one's result and outcome are applied.
  const reloadSeq = useRef(0);
  // Each list's item writes, clear, delete and edits share one group, so a
  // clear or delete is ordered with that list's item writes only.
  const inflight = useRef(createInflight({ onSettle: () => { writeSeq.current += 1; } }));
  // Item writes can be queued behind a clear: read the lists as they are when
  // the write runs, not as they were when it was clicked. The ref changes
  // together with the state, because a queued write runs before React re-renders.
  const listsRef = useRef(lists);
  const setLists = useCallback((next: UserList[] | ((prev: UserList[]) => UserList[])) => {
    listsRef.current = typeof next === "function" ? next(listsRef.current) : next;
    setListsState(listsRef.current);
  }, []);

  const fetchLists = useCallback(async ({ quiet = false }: ReloadOptions = {}) => {
    if (!isAuthenticated) return;
    // A response that lands after sign-out belongs to the previous account.
    const gen = currentSessionGeneration();
    if (!quiet) setReloading(true);
    try {
      await guardedReload(
        writeSeq,
        () => fetchAllPages<UserListDTO>(userApi, "/lists/"),
        (data) => {
          if (!isCurrentSession(gen)) return;
          setLists(data.map(mapList));
          setError(null);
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
  }, [isAuthenticated, setLists]);

  useEffect(() => {
    if (!isAuthenticated) { setLists([]); setError(null); setReloading(false); return; }
    fetchLists().catch(() => { /* recorded in `error` */ });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);

  // Keyed by the normalized name: a double-click (or double Enter) on "create"
  // gets the first request's result instead of making a second, identical list.
  // `createdAt` only from a backup restore: the server keeps the original time.
  // `ranked` from a restore or Duplicate: the titles added next are then ranked
  // in the order they're sent.
  const createList = useCallback((
    name: string, description: string, { createdAt, ranked }: { createdAt?: string; ranked?: boolean } = {},
  ): Promise<UserList | undefined> =>
    inflight.current.run(`create-${name.trim().toLowerCase()}`, async () => {
      if (!isAuthenticated) return undefined;
      const gen = currentSessionGeneration();
      const { data } = await userApi.post<UserListDTO>("/lists/", {
        name, description, ...(createdAt ? { createdAt } : {}), ...(ranked ? { ranked } : {}),
      });
      if (!isCurrentSession(gen)) return undefined;
      const created = mapList(data);
      // Newest first, like the API (-created_at), so a reload doesn't move it.
      setLists((prev) => [created, ...prev]);
      return created;
    }), [isAuthenticated, setLists]);

  const deleteList = useCallback((id: number) => inflight.current.group(id).runExclusive(async () => {
    if (!isAuthenticated) return;
    const gen = currentSessionGeneration();
    await userApi.delete(`/lists/${id}/`);
    if (!isCurrentSession(gen)) return;
    setLists((prev) => prev.filter((l) => l.id !== id));
  }, "delete"), [isAuthenticated, setLists]);

  // In the list's group: waits for a pending clear or delete of that list.
  const updateList = useCallback((id: number, patch: { name?: string; description?: string }) =>
    inflight.current.group(id).run("details", async () => {
      if (!isAuthenticated) return;
      const gen = currentSessionGeneration();
      const { data } = await userApi.patch<UserListDTO>(`/lists/${id}/`, patch);
      if (!isCurrentSession(gen)) return;
      setLists((prev) => prev.map((l) => (l.id !== id ? l : { ...l, name: data.name, description: data.description })));
    }, `update:${JSON.stringify(patch)}`), [isAuthenticated, setLists]);

  const addToList = useCallback((listId: number, entry: WatchlistInput) =>
    inflight.current.group(listId).run(titleKey(entry.id, entry.type), async () => {
    if (!isAuthenticated) return;
    const list = listsRef.current.find((l) => l.id === listId);
    if (list?.items.some((i) => i.id === entry.id && i.type === entry.type)) return;
    const gen = currentSessionGeneration();
    // The server refuses a blank title on a single add, and TMDB can give one.
    const title = mediaLabel(entry.title, entry.id);
    const { data } = await userApi.post<UserListItemDTO>(`/lists/${listId}/items/`, {
      mediaId: entry.id,
      mediaType: entry.type,
      title,
      posterPath: entry.posterPath,
      voteAverage: entry.voteAverage,
    });
    if (!isCurrentSession(gen)) return;
    setLists((prev) =>
      prev.map((l) => {
        if (l.id !== listId) return l;
        const alreadyIn = l.items.some((i) => i.id === entry.id && i.type === entry.type);
        if (alreadyIn) return l;
        const added = {
          id: entry.id,
          type: entry.type,
          title,
          posterPath: entry.posterPath,
          voteAverage: entry.voteAverage,
          addedAt: data.addedAt,
          position: data.position ?? null,
          _itemId: data.id,
        };
        // Where the server lists it: after the last rank, or newest first.
        return { ...l, items: l.ranked ? [...l.items, added] : [added, ...l.items] };
      })
    );
  }, "add"), [isAuthenticated, setLists]);

  const removeFromList = useCallback((listId: number, itemId: number, type: string) =>
    inflight.current.group(listId).run(titleKey(itemId, type), async () => {
    if (!isAuthenticated) return;
    const rowId = serverItemId(listsRef.current, listId, itemId, type);
    if (!rowId) return;
    const gen = currentSessionGeneration();
    await userApi.delete(`/lists/${listId}/items/${rowId}/`);
    if (!isCurrentSession(gen)) return;
    setLists((prev) => prev.map((l) => (
      l.id !== listId ? l : withoutItems(l, (i) => i.id === itemId && i.type === type)
    )));
  }, "remove"), [isAuthenticated, setLists]);

  // Waits for the list's pending item writes, and item writes started
  // meanwhile wait for it, so the list follows the order the user acted in.
  const clearList = useCallback((listId: number) => inflight.current.group(listId).runExclusive(async () => {
    if (!isAuthenticated) return;
    const gen = currentSessionGeneration();
    await userApi.delete(`/lists/${listId}/items/clear/`);
    if (!isCurrentSession(gen)) return;
    setLists((prev) =>
      prev.map((l) => (l.id !== listId ? l : { ...l, items: [] }))
    );
  }, "clear"), [isAuthenticated, setLists]);

  // item-notes: shown once the server accepted it (a too-long note is a 400).
  // Shares the title's slot in the list's group, like its add and remove.
  const setItemNote = useCallback((listId: number, itemId: number, type: string, note: string) =>
    inflight.current.group(listId).run(titleKey(itemId, type), async () => {
    if (!isAuthenticated) return;
    const rowId = serverItemId(listsRef.current, listId, itemId, type);
    // Removed meanwhile: the note dialog reports it instead of a save.
    if (!rowId) throw new EntryGoneError("list");
    const gen = currentSessionGeneration();
    const { data } = await userApi.patch<UserListItemDTO>(`/lists/${listId}/items/${rowId}/`, { note });
    if (!isCurrentSession(gen)) return;
    setLists((prev) => prev.map((l) => (
      l.id !== listId
        ? l
        : { ...l, items: l.items.map((i) => (i.id === itemId && i.type === type ? { ...i, note: data.note } : i)) }
    )));
  }, "note"), [isAuthenticated, setLists]);

  // ranked-lists: both answer with the whole list as the server has it now,
  // which replaces ours, so a stale tab shows the real order after its write.
  // Exclusive in the list's group: ordered with its item writes, and a late
  // answer can't bring back an item removed meanwhile.
  const replaceList = useCallback((data: UserListDTO) => {
    setLists((prev) => prev.map((l) => (l.id === data.id ? mapList(data) : l)));
  }, [setLists]);

  const setRanked = useCallback((listId: number, ranked: boolean) =>
    inflight.current.group(listId).runExclusive(async () => {
      if (!isAuthenticated) return;
      const gen = currentSessionGeneration();
      const { data } = await userApi.patch<UserListDTO>(`/lists/${listId}/`, { ranked });
      if (isCurrentSession(gen)) replaceList(data);
    }, `ranked:${ranked}`), [isAuthenticated, replaceList]);

  const moveInList = useCallback((listId: number, itemId: number, type: string, position: number) =>
    inflight.current.group(listId).runExclusive(async () => {
      if (!isAuthenticated) return;
      const rowId = serverItemId(listsRef.current, listId, itemId, type);
      if (!rowId) throw new EntryGoneError("list");
      const gen = currentSessionGeneration();
      const { data } = await userApi.post<UserListDTO>(`/lists/${listId}/items/${rowId}/move/`, { position });
      if (isCurrentSession(gen)) replaceList(data);
    }, `move:${titleKey(itemId, type)}:${position}`), [isAuthenticated, replaceList]);

  const isInList = useCallback((listId: number, id: number, type: string): boolean => {
    const list = lists.find((l) => l.id === listId);
    return list ? list.items.some((i) => i.id === id && i.type === type) : false;
  }, [lists]);

  // Several titles of one list in one request per 500 (library-bulk-actions),
  // ordered with that list's item writes like clearList.
  const removeManyFromList = useCallback((listId: number, titles: { id: number; type: WatchlistInput["type"] }[]) =>
    inflight.current.group(listId).runExclusive(() => removeManyTitles({ listId }, titles, (keys) => {
      setLists((prev) => prev.map((l) => (
        l.id !== listId ? l : withoutItems(l, (i) => keys.has(titleKey(i.id, i.type)))
      )));
    }), removeManyAction(titles)), [setLists]);

  // Every list holding the title gets the refreshed title/poster/score after a detail page's snapshot update
  // succeeded (library-snapshots). The caller checks the session; no inflight
  // slot, since a row removed meanwhile just isn't there to update.
  const applySnapshot = useCallback((id: number, type: string, fields: SnapshotFields) => {
    if (!isAuthenticated) return;
    setLists((prev) => {
      let changed = false;
      const next = prev.map((l) => {
        const items = applySnapshotToRows(l.items, id, type, fields);
        if (items === l.items) return l;
        changed = true;
        return { ...l, items };
      });
      return changed ? next : prev;
    });
  }, [isAuthenticated, setLists]);

  return {
    lists, isLoading, error, createList, deleteList, updateList, addToList, removeFromList, clearList, isInList,
    reloadLists: fetchLists, applySnapshot, removeManyFromList, setItemNote, setRanked, moveInList,
  };
}
