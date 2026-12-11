import { useCallback, useRef } from "react";
import { useRatingsContext } from "../context/RatingsContext";
import { useToast } from "./useToast";
import { getApiError } from "../utils/apiError";
import { mediaLabel } from "../utils/mediaLabel";
import type { MediaType } from "../types";

/** The title a rating dialog is about. `title` may be the stored (possibly blank) one. */
export interface RateTarget {
  id: number;
  type: MediaType;
  title: string | null | undefined;
}

interface Options {
  /** Runs after a save the server accepted (the follow nudge, Welcome's tile). */
  onSaved?: (target: RateTarget, score: number) => void;
  /** Runs after a removal the server accepted. */
  onRemoved?: (target: RateTarget) => void;
}

/**
 * The one save/remove path for every rating dialog (shared-detail-header):
 * the same toasts everywhere, shown only after the server accepted the change,
 * and a rethrow on failure so `RatingModal` stays open with what was entered.
 * The target is passed per call, so one hook serves a whole grid or list.
 */
export function useRateTitle({ onSaved, onRemoved }: Options = {}) {
  const { set, remove: removeRating } = useRatingsContext();
  const { showSuccess, showError } = useToast();
  // Read through refs: callers pass inline callbacks, and save/remove stay stable.
  const savedRef = useRef(onSaved);
  savedRef.current = onSaved;
  const removedRef = useRef(onRemoved);
  removedRef.current = onRemoved;

  const save = useCallback(async (target: RateTarget, score: number, review: string) => {
    // The label, not a blank stored title: the endpoint refuses a blank one.
    const label = mediaLabel(target.title, target.id);
    try {
      await set(target.id, target.type, label, score, review);
    } catch (err) {
      showError(getApiError(err, "Failed to save rating."));
      throw err;
    }
    showSuccess(`Rated ${label} ${score}/10`);
    savedRef.current?.(target, score);
  }, [set, showSuccess, showError]);

  const remove = useCallback(async (target: RateTarget) => {
    const label = mediaLabel(target.title, target.id);
    try {
      await removeRating(target.id, target.type);
    } catch (err) {
      showError(getApiError(err, "Failed to remove rating."));
      throw err;
    }
    showSuccess(`Removed your rating of ${label}`);
    removedRef.current?.(target);
  }, [removeRating, showSuccess, showError]);

  return { save, remove };
}
