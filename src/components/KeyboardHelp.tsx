import { Fragment, useEffect, useState } from "react";
import { Modal, Typography, theme } from "antd";
import { hasCommandModifier, isForeignTarget } from "../utils/keyTargets";
import { FONT_SIZE } from "../constants/typography";

export const KEYBOARD_HELP_TITLE = "Keyboard shortcuts";

interface Shortcut {
  keys: string[];
  does: string;
}

interface Group {
  heading: string;
  items: Shortcut[];
}

export const SHORTCUT_GROUPS: Group[] = [
  {
    heading: "Poster grids",
    items: [
      { keys: ["←", "→"], does: "Previous or next card" },
      { keys: ["↑", "↓"], does: "Card above or below" },
      { keys: ["Home", "End"], does: "First or last loaded card" },
    ],
  },
  {
    heading: "Movie and TV cards (browse and search)",
    items: [
      { keys: ["w"], does: "Add to or remove from the watchlist" },
      { keys: ["m"], does: "Mark as watched" },
    ],
  },
  {
    heading: "Rate watched titles",
    items: [
      { keys: ["1", "…", "9", "0"], does: "Rate 1 to 10 (0 is 10)" },
      { keys: ["s"], does: "Skip this title" },
      { keys: ["u"], does: "Undo the last one" },
    ],
  },
  {
    heading: "Anywhere",
    items: [
      { keys: ["/"], does: "Go to the search box" },
      { keys: ["?"], does: "Show this list" },
    ],
  },
];

/**
 * The key list (`keyboard-grids`), opened by `?` anywhere outside a field,
 * dialog, drawer or menu. Mounted once in the shell. antd's Modal returns focus
 * to where it was on close.
 */
export default function KeyboardHelp() {
  const { token } = theme.useToken();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || hasCommandModifier(e) || isForeignTarget(e.target)) return;
      // antd closes on an Escape inside the dialog only, and focus moves in
      // after the open animation: an Escape pressed before that came from the
      // page and did nothing.
      if (e.key === "Escape" && open) {
        setOpen(false);
        return;
      }
      if (e.key !== "?" || e.repeat) return;
      e.preventDefault();
      setOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <Modal open={open} title={KEYBOARD_HELP_TITLE} footer={null} onCancel={() => setOpen(false)} destroyOnHidden>
      {SHORTCUT_GROUPS.map((group) => (
        <section key={group.heading} aria-label={group.heading} style={{ marginBottom: 16 }}>
          <Typography.Title level={3} style={{ fontSize: FONT_SIZE.body, marginBottom: 8, color: token.colorTextSecondary }}>
            {group.heading}
          </Typography.Title>
          <dl style={{ display: "grid", gridTemplateColumns: "max-content 1fr", columnGap: 16, rowGap: 6, margin: 0 }}>
            {group.items.map((item) => (
              <Fragment key={item.does}>
                <dt style={{ whiteSpace: "nowrap" }}>
                  {item.keys.map((k) => (
                    k === "…" ? <span key={k} aria-hidden="true"> … </span> : <Typography.Text key={k} keyboard>{k}</Typography.Text>
                  ))}
                </dt>
                <dd style={{ margin: 0 }}>{item.does}</dd>
              </Fragment>
            ))}
          </dl>
        </section>
      ))}
    </Modal>
  );
}
