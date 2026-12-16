import { useCallback } from "react";
import { currentSessionGeneration, isCurrentSession, SessionEndedError } from "../api/userApi";
import { useWatchedContext } from "../context/WatchedContext";
import { useWatchlistContext } from "../context/WatchlistContext";
import type { MediaType } from "../types";
import { getApiError } from "../utils/apiError";
import { PIN_LIMIT } from "../utils/importSummary";
import { mediaLabel } from "../utils/mediaLabel";
import { LibraryFullError } from "../utils/restoreEntry";
import { titleKey } from "../utils/titleKey";
import { useToast } from "./useToast";

/**
 * The removals that never ask (undo-removals): unwatch and, outside the
 * Watchlist page, watchlist removal. The message comes once the server accepted
 * the removal and offers Undo, which puts the entry back as it was. A removal
 * behind a confirm doesn't go through here.
 */
export function useUndoableRemoval() {
  const { remove: removeWatched, restore: restoreWatched } = useWatchedContext();
  const { remove: removeFromWatchlist, restore: restoreToWatchlist } = useWatchlistContext();
  const { showError, showSuccess, showUndo } = useToast();

  const removeWithUndo = useCallback(async <T>(id: number, type: MediaType, title: string, collection: {
    remove: () => Promise<T | undefined>;
    /** Resolves with true when the entry came back without its pin. */
    restore: (entry: T) => Promise<boolean | void>;
    name: string;
    place: string;
    failed: string;
  }) => {
    const { remove, restore, name, place, failed } = collection;
    const label = mediaLabel(title, id);
    const gen = currentSessionGeneration();

    const undo = async (removed: T) => {
      try {
        const pinDropped = await restore(removed);
        showSuccess(pinDropped
          ? `${label} is back in your ${place}, not pinned: at most ${PIN_LIMIT} titles can be pinned`
          : `${label} is back in your ${place}`);
      } catch (err) {
        if (err instanceof SessionEndedError) return;
        showError(err instanceof LibraryFullError
          ? `Couldn't undo: your ${place} is full.`
          : getApiError(err, `Failed to put ${label} back.`));
      }
    };

    try {
      const removed = await remove();
      // Nothing of ours was removed (already gone in another tab): nothing to undo.
      if (!removed) { showSuccess(`Removed from ${name}`); return; }
      // The message can outlive the session; Undo does nothing then (as in useMuteTitle).
      showUndo(`Removed from ${name}: ${label}`, titleKey(id, type), () => { if (isCurrentSession(gen)) void undo(removed); });
    } catch (err) {
      if (err instanceof SessionEndedError) return;
      showError(getApiError(err, failed));
    }
  }, [showError, showSuccess, showUndo]);

  const unwatch = useCallback((id: number, type: MediaType, title: string) =>
    removeWithUndo(id, type, title, {
      remove: () => removeWatched(id, type), restore: restoreWatched,
      name: "watched", place: "watched history", failed: "Failed to update watched status.",
    }), [removeWithUndo, removeWatched, restoreWatched]);

  const unlist = useCallback((id: number, type: MediaType, title: string) =>
    removeWithUndo(id, type, title, {
      remove: () => removeFromWatchlist(id, type), restore: restoreToWatchlist,
      name: "watchlist", place: "watchlist", failed: "Failed to update watchlist.",
    }), [removeWithUndo, removeFromWatchlist, restoreToWatchlist]);

  return { unwatch, unlist };
}
