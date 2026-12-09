import { useContext, useEffect, useRef } from "react";
import { currentSessionGeneration, isCurrentSession, refreshSnapshot } from "../api/userApi";
import { AbandonedContext } from "../context/AbandonedContext";
import { ListsContext } from "../context/ListsContext";
import { RatingsContext } from "../context/RatingsContext";
import { WatchedContext } from "../context/WatchedContext";
import { WatchlistContext } from "../context/WatchlistContext";
import type { MediaType } from "../types";
import { snapshotUpdate, type LoadedSnapshot, type StoredSnapshot } from "../utils/librarySnapshot";
import { titleKey } from "../utils/titleKey";

/**
 * library-snapshots: once a detail page has loaded a title, brings the title,
 * poster and score stored with the user's library rows for it up to date, in
 * one request and only when a stored copy is out of date. Waits for the
 * library to finish loading, sends at most once per mounted title (a ref, so
 * StrictMode's replay and re-renders don't send twice), applies the result to
 * every library collection on success and stays silent on failure: the user
 * didn't ask for it.
 */
export function useLibrarySnapshotRefresh(type: MediaType, id: number | null, loaded: LoadedSnapshot | null) {
  // Read directly, not through the throwing use*Context hooks: a page rendered
  // without the providers (some tests) just doesn't refresh.
  const watchlist = useContext(WatchlistContext);
  const watched = useContext(WatchedContext);
  const ratings = useContext(RatingsContext);
  const lists = useContext(ListsContext);
  // Optional: a page without the shelf provider still refreshes the rest.
  const shelf = useContext(AbandonedContext);
  const done = useRef(new Set<string>());

  const libraryLoading = !watchlist || !watched || !ratings || !lists
    || watchlist.isLoading || watched.isLoading || ratings.isLoading || lists.isLoading
    || !!shelf?.isLoading;
  const title = loaded?.title;
  const posterPath = loaded?.posterPath;
  const voteAverage = loaded?.voteAverage;
  const hasLoaded = loaded !== null;

  useEffect(() => {
    if (id === null || !hasLoaded || libraryLoading || !watchlist || !watched || !ratings || !lists) return;
    const key = titleKey(id, type);
    if (done.current.has(key)) return;
    done.current.add(key);

    const same = (row: { id: number; type: string }) => row.id === id && row.type === type;
    const stored: StoredSnapshot[] = [
      ...watchlist.watchlist.filter(same),
      ...watched.watchedList.filter(same),
      ...lists.lists.flatMap((l) => l.items.filter(same)),
      ...(shelf?.abandoned.filter(same) ?? []),
      ...(ratings.ratings[key] ? [{ title: ratings.ratings[key].title }] : []),
    ];
    const fields = snapshotUpdate(stored, { title, posterPath, voteAverage });
    if (!fields) return;

    const gen = currentSessionGeneration();
    refreshSnapshot(id, type, fields).then(() => {
      if (!isCurrentSession(gen)) return;
      watchlist.applySnapshot(id, type, fields);
      watched.applySnapshot(id, type, fields);
      lists.applySnapshot(id, type, fields);
      ratings.applySnapshot(id, type, fields);
      shelf?.applySnapshot(id, type, fields);
    }).catch(() => { /* opportunistic: a failure changes nothing and shows nothing */ });
  }, [id, type, hasLoaded, title, posterPath, voteAverage, libraryLoading, watchlist, watched, ratings, lists, shelf]);
}
