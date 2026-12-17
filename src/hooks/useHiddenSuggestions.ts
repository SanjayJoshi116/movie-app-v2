import { useCallback, useEffect, useMemo } from "react";
import {
  currentSessionGeneration,
  hideSuggestion,
  isCurrentSession,
  SessionEndedError,
  unhideSuggestion,
} from "../api/userApi";
import type { HiddenSuggestionDTO } from "../types/domain";
import { useLibraryCollection, type CollectionLoad } from "./useLibraryCollection";

const HIDDEN_PEOPLE_CHANGED_EVENT = "cinedb:hidden-people-changed";

/**
 * Hidden people changed outside this hook (a clear, a restore, another tab):
 * a mounted hook reloads them quietly.
 */
export function notifyHiddenPeopleChanged() {
  window.dispatchEvent(new Event(HIDDEN_PEOPLE_CHANGED_EVENT));
}

const EMPTY: HiddenSuggestionDTO[] = [];
const toState = (rows: HiddenSuggestionDTO[]): CollectionLoad<HiddenSuggestionDTO[]> => ({ state: rows, ids: {} });
const without = (list: HiddenSuggestionDTO[], personId: number) => list.filter((h) => h.personId !== personId);

/**
 * People hidden from follow suggestions (follow-suggestions). Only the
 * Following page uses them, so this is a hook, not a provider, and it loads
 * on mount through `useLibraryCollection`. Hide and unhide resolve once the
 * server has it, each person on its own inflight slot.
 */
export function useHiddenSuggestions() {
  const { state: hidden, setState, inflight, isLoading, hasLoaded, error, reload } = useLibraryCollection({
    path: "/follow-suggestions/hidden/", toState, empty: EMPTY,
  });

  useEffect(() => {
    const onChanged = () => { void reload({ quiet: true }); };
    window.addEventListener(HIDDEN_PEOPLE_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(HIDDEN_PEOPLE_CHANGED_EVENT, onChanged);
  }, [reload]);

  const retry = useCallback(() => { reload().catch(() => { /* recorded in `error` */ }); }, [reload]);

  const write = useCallback(
    (personId: number, action: string, send: () => Promise<HiddenSuggestionDTO | void>) =>
      inflight.current.run(String(personId), async () => {
        const gen = currentSessionGeneration();
        const row = await send();
        if (!isCurrentSession(gen)) throw new SessionEndedError();
        setState((prev) => (row ? [row, ...without(prev, personId)] : without(prev, personId)));
      }, action),
    [inflight, setState],
  );

  const hide = useCallback(
    (personId: number, name: string) => write(personId, "hide", async () => (await hideSuggestion(personId, name)).data),
    [write],
  );
  const unhide = useCallback(
    (personId: number) => write(personId, "unhide", async () => { await unhideSuggestion(personId); }),
    [write],
  );

  // A failed reload after a good load keeps the list: only "never loaded" is an error.
  const failed = error != null && !hasLoaded;
  return useMemo(
    () => ({ hidden, loading: isLoading, error: failed, retry, hide, unhide }),
    [hidden, isLoading, failed, retry, hide, unhide],
  );
}

export type HiddenPeople = ReturnType<typeof useHiddenSuggestions>;
