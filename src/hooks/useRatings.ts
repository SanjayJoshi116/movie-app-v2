import { useCallback } from "react";
import userApi, { currentSessionGeneration, isCurrentSession } from "../api/userApi";
import { useLibraryCollection, type CollectionLoad } from "./useLibraryCollection";
import type { RatingEntry, RatingEntryDTO, RatingsMap } from "../types";
import { titleKey } from "../utils/titleKey";
import { applySnapshotFields, type SnapshotFields } from "../utils/librarySnapshot";


const EMPTY: RatingsMap = {};

function toRatings(rows: RatingEntryDTO[]): CollectionLoad<RatingsMap> {
  const ids: Record<string, number> = {};
  const state: RatingsMap = {};
  rows.forEach((item) => {
    const k = titleKey(item.mediaId, item.mediaType);
    ids[k] = item.id;
    state[k] = {
      id: item.mediaId,
      type: item.mediaType,
      title: item.title,
      userRating: item.userRating,
      review: item.review,
      ratedAt: item.ratedAt,
    };
  });
  return { state, ids };
}

export function useRatings() {
  // Load, session and ordering rules live in the shared core
  // (library-collection-core). Its ref changes together with the state, so
  // `get` reads a rating saved a moment ago even before React re-renders.
  const {
    isAuthenticated, state: ratings, stateRef: ratingsRef, setState: setRatings,
    dbIdMap, inflight, isLoading, hasLoaded, error, reload,
  } = useLibraryCollection({ path: "/ratings/", toState: toRatings, empty: EMPTY });

  const setRaw = useCallback(async (
    id: number,
    type: string,
    title: string,
    userRating: number,
    review: string,
  ) => {
    if (!isAuthenticated) return;
    const gen = currentSessionGeneration();
    const { data } = await userApi.post<RatingEntryDTO>("/ratings/", {
      mediaId: id,
      mediaType: type,
      title,
      userRating,
      review,
    });
    if (!isCurrentSession(gen)) return;
    const k = titleKey(id, type);
    dbIdMap.current[k] = data.id;
    setRatings((prev) => ({
      ...prev,
      [k]: {
        id,
        type: type as RatingEntry["type"],
        title,
        userRating,
        review,
        ratedAt: data.ratedAt,
      },
    }));
  }, [isAuthenticated, dbIdMap, setRatings]);

  const get = useCallback((id: number, type: string): RatingEntry | null =>
    ratingsRef.current[titleKey(id, type)] ?? null,
  [ratingsRef]);

  const removeRaw = useCallback(async (id: number, type: string) => {
    if (!isAuthenticated) return;
    const k = titleKey(id, type);
    const dbId = dbIdMap.current[k];
    if (dbId == null) return;
    const gen = currentSessionGeneration();
    await userApi.delete(`/ratings/${dbId}/`);
    if (!isCurrentSession(gen)) return;
    delete dbIdMap.current[k];
    setRatings((prev) => {
      const next = { ...prev };
      delete next[k];
      return next;
    });
  }, [isAuthenticated, dbIdMap, setRatings]);

  // One in-flight slot per title, like the other library hooks: saving the
  // same rating twice sends one request, and a different save or a remove
  // runs after the pending one with its own outcome.
  const set = useCallback(
    (id: number, type: string, title: string, userRating: number, review = "") =>
      inflight.current.run(titleKey(id, type), () => setRaw(id, type, title, userRating, review),
        `set:${userRating}:${review}`),
    [setRaw, inflight],
  );

  const remove = useCallback(
    (id: number, type: string) => inflight.current.run(titleKey(id, type), () => removeRaw(id, type), "remove"),
    [removeRaw, inflight],
  );

  // Refreshed title/poster/score after a detail page's snapshot update
  // succeeded (library-snapshots). The caller checks the session; no inflight
  // slot, since a row removed meanwhile just isn't there to update.
  const applySnapshot = useCallback((id: number, type: string, fields: SnapshotFields) => {
    if (!isAuthenticated) return;
    const k = titleKey(id, type);
    setRatings((prev) => {
      const row = prev[k];
      if (!row) return prev;
      // Ratings store only a title: their poster and score are never set.
      return { ...prev, [k]: applySnapshotFields(row, fields) };
    });
  }, [isAuthenticated, setRatings]);

  return { ratings, isLoading, hasLoaded, error, set, get, remove, reload, applySnapshot };
}
