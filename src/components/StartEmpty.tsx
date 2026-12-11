import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Empty, Space } from "antd";
import { isPlainClick } from "./CardLink";

export interface StartAction {
  key: string;
  label: string;
  icon?: ReactNode;
  /** A route to open (rendered as a link), or a handler (a dialog in place). */
  href?: string;
  onClick?: () => void;
}

interface Props {
  icon: ReactNode;
  description: ReactNode;
  /** The first is the primary action. */
  actions: StartAction[];
  /** A line under the buttons (e.g. a way to start from elsewhere). */
  hint?: ReactNode;
}

/**
 * An empty library page that offers its ways to start (teaching-empty-states):
 * the description, then the actions as buttons that wrap on a phone instead of
 * overflowing. Shown only after a successful load, never while loading or
 * after a failed one.
 */
export function StartEmpty({ icon, description, actions, hint }: Props) {
  const navigate = useNavigate();
  return (
    <Empty image={icon} description={description} style={{ padding: "60px 0" }}>
      <Space wrap size={[8, 8]} style={{ justifyContent: "center" }}>
        {actions.map((a, i) => (
          <Button
            key={a.key}
            type={i === 0 ? "primary" : "default"}
            icon={a.icon}
            href={a.href}
            onClick={(e) => {
              // A real link: a plain click stays in the app, a modifier click opens a tab.
              if (a.href && isPlainClick(e)) {
                e.preventDefault();
                navigate(a.href);
              }
              a.onClick?.();
            }}
          >
            {a.label}
          </Button>
        ))}
      </Space>
      {hint && <div style={{ marginTop: 12 }}>{hint}</div>}
    </Empty>
  );
}
