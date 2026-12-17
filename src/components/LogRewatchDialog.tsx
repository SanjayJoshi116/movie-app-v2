import { useRewatches } from "../context/RewatchesContext";
import { useToast } from "../hooks/useToast";
import type { MediaType } from "../types";
import { getApiError } from "../utils/apiError";
import { MarkWatchedModal, type WatchDetails } from "./MarkWatchedModal";

interface Props {
  mediaId: number;
  mediaType: MediaType;
  onClose: () => void;
}

/** "Log a rewatch" (rewatches): Mark as Watched's dialog, saving a later
 *  viewing beside the first watch. Mounted only while open. */
export function LogRewatchDialog({ mediaId, mediaType, onClose }: Props) {
  const { log } = useRewatches();
  const { showSuccess, showInfo, showError } = useToast();

  const save = async ({ watchedAt, runtimeMinutes, platform }: WatchDetails) => {
    try {
      const added = await log({ mediaId, mediaType, watchedAt, runtimeMinutes, platform });
      if (added) showSuccess("Rewatch logged");
      else showInfo("A rewatch is already logged for that day.");
    } catch (err) {
      showError(getApiError(err, "Failed to log the rewatch."));
      throw err; // the dialog stays open as entered
    }
    onClose();
  };

  return <MarkWatchedModal open rewatch mediaId={mediaId} mediaType={mediaType} onCancel={onClose} onConfirm={save} />;
}
