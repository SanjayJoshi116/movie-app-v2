import { useCallback, useContext, useRef } from "react";
import { App } from "antd";
import { currentSessionGeneration, isCurrentSession, SessionEndedError } from "../api/userApi";
import { RewatchesContext } from "../context/RewatchesContext";
import type { MediaType } from "../types";
import { getApiError } from "../utils/apiError";
import { plural } from "../utils/plural";
import { titleKey } from "../utils/titleKey";
import { useToast } from "./useToast";

/** What unmarking takes with it: "Also removes 2 rewatches". */
export const rewatchLossText = (count: number) => `Also removes ${plural(count, "rewatch", "rewatches")}`;

/** The bulk remove's warning; `count` is undefined while the rewatches haven't loaded. */
export const bulkRewatchLossText = (count: number | undefined) =>
  count === undefined ? "Also removes any rewatches of them. This can't be undone."
    : count > 0 ? `${rewatchLossText(count)}. This can't be undone.` : undefined;

/**
 * Asked before a watch is removed (rewatches): the server removes the title's
 * rewatches with it, and Undo couldn't bring them back. Resolves "none" when
 * the title has none (nothing is asked), "accepted" when the user agreed, or
 * "stop": declined, already asking, or the count couldn't be read (reported).
 */
export function useRewatchLoss() {
  const countFor = useContext(RewatchesContext)?.countFor;
  const { modal } = App.useApp();
  const { showError } = useToast();
  const asking = useRef(new Set<string>());

  return useCallback(async (id: number, type: MediaType, label: string): Promise<"none" | "accepted" | "stop"> => {
    if (!countFor) return "none";
    const key = titleKey(id, type);
    if (asking.current.has(key)) return "stop"; // a double click
    asking.current.add(key);
    const gen = currentSessionGeneration();
    try {
      const count = await countFor(id, type);
      if (!isCurrentSession(gen)) return "stop";
      if (count === 0) return "none";
      const accepted = await modal.confirm({
        title: "Mark as unwatched?",
        content: `${rewatchLossText(count)} of ${label}. This can't be undone.`,
        okText: "Mark Unwatched",
        okButtonProps: { danger: true },
      });
      return accepted && isCurrentSession(gen) ? "accepted" : "stop";
    } catch (err) {
      if (!(err instanceof SessionEndedError)) showError(getApiError(err, "Failed to update watched status."));
      return "stop";
    } finally {
      asking.current.delete(key);
    }
  }, [countFor, modal, showError]);
}
