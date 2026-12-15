import { useState } from "react";
import { useRatingsContext } from "../context/RatingsContext";
import { useWatchedContext } from "../context/WatchedContext";
import { useWatchlistContext } from "../context/WatchlistContext";
import { useToast } from "./useToast";
import { useRateTitle } from "./useRateTitle";
import { getApiError } from "../utils/apiError";
import { NUDGE_MIN_RATING } from "../utils/followNudge";
import type { MediaType } from "../types";
import type { WatchDetails } from "../components/MarkWatchedModal";

/** What a detail page's header and dialogs need about its title, movie or TV. */
export interface TitleSummary {
  id: number;
  type: MediaType;
  title: string;
  posterPath: string | null;
  backdropPath: string | null;
  voteAverage: number;
}

/**
 * The detail page's title actions (shared-detail-header): watchlist, watched,
 * rating, add to list, their dialogs and the follow nudge. Owned by the page,
 * not the header, because parts outside the header open these dialogs too
 * (the TV finish-show offer, "Your take" in the Reviews section).
 * Writes are explicit add/remove from what the button showed, never toggle.
 */
export function useTitleActions(summary: TitleSummary) {
  const { id, type, title, posterPath, voteAverage } = summary;
  const { isIn: isInWatchlist, add: addToWatchlist, remove: removeFromWatchlist } = useWatchlistContext();
  const { get: getRating } = useRatingsContext();
  const { isWatched, hasLoaded: watchedLoaded, add: addWatched, remove: removeWatched } = useWatchedContext();
  const { showSuccess, showError } = useToast();
  const [ratingOpen, setRatingOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [markWatchedOpen, setMarkWatchedOpen] = useState(false);
  // follow-nudge: open after a saved rating of 9 or more; "Not now" lasts for
  // this visit (routes are keyed on the pathname).
  const [nudgeOpen, setNudgeOpen] = useState(false);
  const [nudgeDismissed, setNudgeDismissed] = useState(false);
  const rateTitle = useRateTitle({
    onSaved: (_target, score) => { if (score >= NUDGE_MIN_RATING) setNudgeOpen(true); },
  });

  const inWatchlist = isInWatchlist(id, type);
  const watched = isWatched(id, type);
  const myRating = getRating(id, type);
  const item = { id, type, title, posterPath, voteAverage };

  // What the button showed decides the action, never the state at run time.
  const onWatchlistClick = async () => {
    try {
      if (inWatchlist) await removeFromWatchlist(id, type);
      else await addToWatchlist(item);
      showSuccess(inWatchlist ? "Removed from watchlist" : "Added to watchlist");
    } catch (err) {
      showError(getApiError(err, "Failed to update watchlist."));
    }
  };

  // Marking opens MarkWatchedModal; unmarking is immediate.
  const onWatchedClick = async () => {
    if (!watched) {
      setMarkWatchedOpen(true);
      return;
    }
    try {
      await removeWatched(id, type);
      showSuccess("Removed from watched");
    } catch (err) {
      showError(getApiError(err, "Failed to update watched status."));
    }
  };

  // Rejects on failure (after its toast), so the dialog stays open with what was typed.
  const confirmMarkWatched = async (details: WatchDetails) => {
    try {
      await addWatched({ ...item, ...details });
      showSuccess("Marked as watched");
    } catch (err) {
      showError(getApiError(err, "Failed to mark as watched."));
      throw err;
    }
    setMarkWatchedOpen(false);
  };

  return {
    summary,
    inWatchlist,
    watchedLoaded,
    watched,
    myRating,
    onWatchlistClick,
    onWatchedClick,
    openRating: () => setRatingOpen(true),
    openList: () => setListOpen(true),
    openMarkWatched: () => setMarkWatchedOpen(true),
    ratingOpen,
    closeRating: () => setRatingOpen(false),
    listOpen,
    closeList: () => setListOpen(false),
    markWatchedOpen,
    closeMarkWatched: () => setMarkWatchedOpen(false),
    confirmMarkWatched,
    saveRating: (score: number, review: string) => rateTitle.save(summary, score, review),
    removeRating: () => rateTitle.remove(summary),
    showNudge: nudgeOpen && !nudgeDismissed,
    dismissNudge: () => setNudgeDismissed(true),
  };
}

export type TitleActions = ReturnType<typeof useTitleActions>;
