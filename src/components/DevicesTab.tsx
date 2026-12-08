import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Popconfirm, Skeleton, Tag, Typography, theme } from "antd";
import { DesktopOutlined, LogoutOutlined, MobileOutlined, QuestionCircleOutlined } from "@ant-design/icons";
import { currentSessionGeneration, endOtherSessions, endSession, getSessions, isCurrentSession } from "../api/userApi";
import type { SessionDTO } from "../types/domain";
import { getApiError } from "../utils/apiError";
import { formatDateInTz } from "../utils/formatDate";
import { useToast } from "../hooks/useToast";
import { useLatestOnly } from "../hooks/useLatestOnly";
import { ConfirmIconButton } from "./ConfirmIconButton";
import { LoadError } from "./LoadError";
import { FONT_SIZE } from "../constants/typography";

const ICON_STYLE = { fontSize: 20 } as const;

/** No id: a session from before devices were named, so no label to read. */
function DeviceIcon({ id, device }: { id: string | null; device: string }) {
  if (id === null) return <QuestionCircleOutlined aria-hidden style={ICON_STYLE} />;
  return / on (Android|iOS)$/.test(device) ? (
    <MobileOutlined aria-hidden style={ICON_STYLE} />
  ) : (
    <DesktopOutlined aria-hidden style={ICON_STYLE} />
  );
}

function sessionDates(s: SessionDTO): string {
  const parts = [
    // Instants, shown as this device's local day (user-local-dates).
    s.signedInAt ? `Signed in ${formatDateInTz(s.signedInAt)}` : "Sign-in date unknown",
    s.lastActiveAt ? `last active ${formatDateInTz(s.lastActiveAt)}` : null,
  ];
  return parts.filter(Boolean).join(", ");
}

interface Props {
  /** Holds Edit Profile open while a sign-out runs. */
  onBusyChange: (busy: boolean) => void;
}

/**
 * Edit Profile's Devices tab (signed-in-devices): the account's live sessions,
 * with a sign-out per other device and for all others. Mounted on the tab's
 * first opening (antd renders a tab's pane lazily), which is when it loads.
 */
export function DevicesTab({ onBusyChange }: Props) {
  const { token } = theme.useToken();
  const { showSuccess, showError } = useToast();
  const [sessions, setSessions] = useState<SessionDTO[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [loading, setLoading] = useState(true);
  // Which sign-out is running: "others", or the session id being signed out.
  const [running, setRunning] = useState<string | null>(null);
  const busy = running !== null;
  const busyRef = useRef(false);
  const latestLoad = useLatestOnly();

  useEffect(() => {
    onBusyChange(busy);
    return () => onBusyChange(false);
  }, [busy, onBusyChange]);

  const load = useCallback(async () => {
    const gen = currentSessionGeneration();
    const isLatest = latestLoad.start();
    const applies = () => isCurrentSession(gen) && isLatest();
    setLoading(true);
    try {
      const res = await getSessions();
      if (!applies()) return;
      setSessions(Array.isArray(res.data?.sessions) ? res.data.sessions : []);
      setLoadError(false);
    } catch {
      if (!applies()) return;
      setLoadError(true);
    } finally {
      if (applies()) setLoading(false);
    }
  }, [latestLoad]);

  useEffect(() => {
    void load();
  }, [load]);

  /** One sign-out at a time; success shows only after the write resolves. */
  const runSignOut = async (action: string, write: () => Promise<string>, fallback: string) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setRunning(action);
    const gen = currentSessionGeneration();
    try {
      const message = await write();
      if (!isCurrentSession(gen)) return;
      showSuccess(message);
      await load();
    } catch (err) {
      if (isCurrentSession(gen)) showError(getApiError(err, fallback));
    } finally {
      busyRef.current = false;
      if (isCurrentSession(gen)) setRunning(null);
    }
  };

  const signOutOne = (s: SessionDTO) =>
    runSignOut(s.id as string, async () => {
      await endSession(s.id as string);
      return `Signed out ${s.device}.`;
    }, "Couldn't sign out that device. Try again.");

  const signOutOthers = () =>
    runSignOut("others", async () => {
      const res = await endOtherSessions();
      const n = res.data?.ended ?? 0;
      return n === 0 ? "No other devices were signed in." : `Signed out ${n} other device${n === 1 ? "" : "s"}.`;
    }, "Couldn't sign out the other devices. Try again.");

  if (sessions === null) {
    if (loadError && !loading) {
      return <LoadError title="Couldn't load your devices" onRetry={() => void load()} />;
    }
    return <Skeleton active paragraph={{ rows: 3 }} title={false} />;
  }

  const others = sessions.filter((s) => !s.current);
  // Without "This device" in the list, "others" would include this one.
  const canEndOthers = others.length > 0 && sessions.some((s) => s.current);

  return (
    <div>
      <Typography.Paragraph type="secondary" style={{ marginBottom: 12 }}>
        Where your account is signed in. A device you sign out can keep working for up to an hour, until it next
        renews its sign-in.
      </Typography.Paragraph>

      <ul aria-label="Signed-in devices" style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {sessions.map((s, i) => (
          <li
            key={s.id ?? `unnamed-${i}`}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              padding: "10px 0",
              borderBottom: `1px solid ${token.colorBorderSecondary}`,
            }}
          >
            <span style={{ color: token.colorTextSecondary, flexShrink: 0, display: "inline-flex" }}>
              <DeviceIcon id={s.id} device={s.device} />
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <Typography.Text strong style={{ fontSize: FONT_SIZE.body }}>
                  {s.device}
                </Typography.Text>
                {s.current && (
                  <Tag color="success" style={{ margin: 0 }}>
                    This device
                  </Tag>
                )}
              </div>
              <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.caption }}>
                {sessionDates(s)}
              </Typography.Text>
            </div>
            {!s.current && s.id && (
              <ConfirmIconButton
                title={`Sign out ${s.device}?`}
                okText="Sign out"
                onConfirm={() => signOutOne(s)}
                tooltip="Sign out this device"
                ariaLabel={`Sign out ${s.device}`}
                icon={<LogoutOutlined />}
                danger
              />
            )}
          </li>
        ))}
      </ul>

      {loadError && (
        <Typography.Paragraph type="danger" style={{ marginTop: 8, marginBottom: 0 }}>
          Couldn't refresh the list.{" "}
          <Button type="link" size="small" style={{ padding: 0 }} onClick={() => void load()}>
            Retry
          </Button>
        </Typography.Paragraph>
      )}

      <Popconfirm
        title="Sign out all other devices?"
        description="Every device except this one will need to sign in again."
        okText="Sign out others"
        okButtonProps={{ danger: true }}
        cancelText="Cancel"
        onConfirm={signOutOthers}
        disabled={!canEndOthers || busy}
      >
        <Button
          block
          danger
          loading={running === "others"}
          disabled={!canEndOthers || (busy && running !== "others")}
          style={{ marginTop: 16 }}
        >
          Sign out all other devices
        </Button>
      </Popconfirm>
    </div>
  );
}
