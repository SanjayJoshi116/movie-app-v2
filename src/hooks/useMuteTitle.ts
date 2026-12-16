import { useCallback, useMemo } from "react";
import { currentSessionGeneration, isCurrentSession, SessionEndedError } from "../api/userApi";
import { useMuteActions } from "../context/MutedTitlesContext";
import type { MediaType } from "../types";
import { getApiError } from "../utils/apiError";
import { mediaLabel } from "../utils/mediaLabel";
import { titleKey } from "../utils/titleKey";
import { useToast } from "./useToast";

/**
 * "Not interested" and its reverse, with their messages (mute-notification-items):
 * a title leaves once the server accepted the mute, and the toast offers Undo.
 */
export function useMuteTitle() {
  const { mute, unmute } = useMuteActions();
  const { showError, showSuccess, showUndo } = useToast();

  const unmuteTitle = useCallback(async (mediaId: number, mediaType: MediaType, title: string) => {
    const label = mediaLabel(title, mediaId);
    try {
      await unmute(mediaId, mediaType);
      showSuccess(`${label} is back in notifications`);
    } catch (err) {
      if (err instanceof SessionEndedError) return;
      showError(getApiError(err, "Failed to unmute this title."));
    }
  }, [unmute, showError, showSuccess]);

  const muteTitle = useCallback(async (mediaId: number, mediaType: MediaType, title: string) => {
    const label = mediaLabel(title, mediaId);
    try {
      const gen = currentSessionGeneration();
      await mute(mediaId, mediaType, title);
      // The toast can outlive the session: Undo after a sign-out (or as the
      // next account) would unmute for someone else, so it does nothing then.
      showUndo(`Hidden from notifications: ${label}`, titleKey(mediaId, mediaType), () => {
        if (isCurrentSession(gen)) void unmuteTitle(mediaId, mediaType, title);
      });
    } catch (err) {
      if (err instanceof SessionEndedError) return;
      showError(getApiError(err, "Failed to hide this title."));
    }
  }, [mute, unmuteTitle, showError, showUndo]);

  return useMemo(() => ({ muteTitle, unmuteTitle }), [muteTitle, unmuteTitle]);
}
