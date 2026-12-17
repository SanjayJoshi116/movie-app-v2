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
import { useRewatchLoss } from "./useRewatchLoss";
import { useToast } from "./useToast";

/**
 * The removals that never ask (undo-removals): unwatch and, outside the
 * Watchlist page, watchlist removal. The message comes once the server accepted
 * the removal and offers Undo, which puts the entry back as it was. A removal
 * behind a confirm doesn't go through here. The one exception is a title with
 * rewatches: unwatch asks first, and then offers no Undo.
 */
export function useUndoableRemoval() {
  const { remove: removeWatched, restore: restoreWatched } = useWatchedContext();
  const { remove: removeFromWatchlist, restore: restoreToWatchlist } = useWatchlistContext();
  const { showError, showSuccess, showUndo } = useToast();
  const askRewatchLoss = useRewatchLoss();

  const removeWithUndo = useCallback(async <T>(id: number, type: MediaType, title: string, collection: {
    remove: () => Promise<T | undefined>;
    /** Resolves with true when the entry came back without its pin. */
    restore: (entry: T) => Promise<boolean | void>;
    name: string;
    place: string;
    failed: string;
    /** Undo couldn't bring everything back, so it isn't offered. */
    final?: boolean;
  }) => {
    const { remove, restore, name, place, failed, final = false } = collection;
    const label = mediaLabel(title, id);
    const gen = currentSessionGeneration();

    const undo = async (restoring: Promise<boolean | void>) => {
      try {
        const pinDropped = await restoring;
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
      const message = `Removed from ${name}: ${label}`;
      if (final) { showSuccess(message); return; }
      // The message can outlive the session; Undo does nothing then (as in useMuteTitle).
      showUndo(message, titleKey(id, type), () => { if (isCurrentSession(gen)) void undo(restore(removed)); });
    } catch (err) {
      if (err instanceof SessionEndedError) return;
      showError(getApiError(err, failed));
    }
  }, [showError, showSuccess, showUndo]);

  const unwatch = useCallback(async (id: number, type: MediaType, title: string) => {
    const loss = await askRewatchLoss(id, type, mediaLabel(title, id));
    if (loss === "stop") return;
    await removeWithUndo(id, type, title, {
      remove: () => removeWatched(id, type), restore: restoreWatched,
      final: loss === "accepted", // the rewatches are gone for good
      name: "watched", place: "watched history", failed: "Failed to update watched status.",
    });
  }, [askRewatchLoss, removeWithUndo, removeWatched, restoreWatched]);

  const unlist = useCallback((id: number, type: MediaType, title: string) =>
    removeWithUndo(id, type, title, {
      remove: () => removeFromWatchlist(id, type), restore: restoreToWatchlist,
      name: "watchlist", place: "watchlist", failed: "Failed to update watchlist.",
    }), [removeWithUndo, removeFromWatchlist, restoreToWatchlist]);

  return { unwatch, unlist };
}
