import { useCallback } from "react";
import { currentSessionGeneration, isCurrentSession, SessionEndedError } from "../api/userApi";
import { getApiError } from "../utils/apiError";
import { personLabel } from "../utils/personLabel";
import type { HiddenPeople } from "./useHiddenSuggestions";
import { useToast } from "./useToast";

/**
 * "Not interested" on a follow suggestion and its reverse, with their messages
 * (follow-suggestions), as `useMuteTitle` does for titles.
 */
export function useHidePerson({ hide, unhide }: Pick<HiddenPeople, "hide" | "unhide">) {
  const { showError, showSuccess, showUndo } = useToast();

  const restorePerson = useCallback(async (personId: number, name: string) => {
    const label = personLabel(name, personId);
    try {
      await unhide(personId);
      showSuccess(`${label} can be suggested again`);
    } catch (err) {
      if (err instanceof SessionEndedError) return;
      showError(getApiError(err, "Failed to restore this person."));
    }
  }, [unhide, showError, showSuccess]);

  const hidePerson = useCallback(async (personId: number, name: string) => {
    const label = personLabel(name, personId);
    try {
      const gen = currentSessionGeneration();
      await hide(personId, name);
      // The toast can outlive the session: Undo after a sign-out does nothing.
      showUndo(`Won't suggest ${label} again`, `person-${personId}`, () => {
        if (isCurrentSession(gen)) void restorePerson(personId, name);
      });
    } catch (err) {
      if (err instanceof SessionEndedError) return;
      showError(getApiError(err, "Failed to hide this suggestion."));
    }
  }, [hide, restorePerson, showError, showUndo]);

  return { hidePerson, restorePerson };
}
