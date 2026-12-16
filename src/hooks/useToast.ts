import { createElement, useMemo } from "react";
import { App, Button } from "antd";

export function useToast() {
  const { message } = App.useApp();

  // `key: msg` makes an identical message replace the visible one instead of
  // stacking a duplicate (e.g. a deduped double-click settling twice).
  // Memoized so callers can list these in hook deps without re-running every render.
  return useMemo(() => ({
    showSuccess: (msg: string) => message.success({ content: msg, key: msg, duration: 2 }),
    showError: (msg: string) => message.error({ content: msg, key: msg, duration: 3 }),
    showInfo: (msg: string) => message.info({ content: msg, key: msg, duration: 2 }),
    /** A success message with an Undo button, shown long enough to reach it.
     *  `id` names what Undo acts on (a `titleKey`): two titles can share a
     *  name, and the second message must not replace the first one's Undo. */
    showUndo: (msg: string, id: string, onUndo: () => void) => message.success({
      key: `${msg} ${id}`,
      duration: 6,
      content: createElement("span", null, msg, " ", createElement(Button, {
        type: "link", size: "small", style: { padding: 0 },
        onClick: () => { message.destroy(`${msg} ${id}`); onUndo(); },
      }, "Undo")),
    }),
  }), [message]);
}
