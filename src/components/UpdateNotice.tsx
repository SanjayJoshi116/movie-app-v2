import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Space, Typography, theme } from "antd";
import { isPageVisible } from "../utils/pageVisibility";
import { fetchServedScripts, isNewVersion, scriptKey, startingScripts } from "../utils/appVersion";

export const UPDATE_NOTICE_TEXT = "A new version of CINE DB is available.";
/** A tab checks no sooner than this after it opened, and no more often than this. */
export const CHECK_INTERVAL_MS = 10 * 60 * 1000;

/**
 * Tells a long-open tab that a newer deploy is served (`deploy-safe-tabs`).
 * Checks only when the tab comes back to the foreground (focus or becoming
 * visible), never on a timer and never while hidden, at most every
 * `CHECK_INTERVAL_MS`, one `GET /` per check. Later hides the notice until a
 * different version is found. Mounted once in the shell.
 */
export default function UpdateNotice() {
  const { token } = theme.useToken();
  const [newKey, setNewKey] = useState<string | null>(null);
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  // The scripts this tab started with, recorded before React rendered.
  const [running] = useState(startingScripts);
  // Starts at mount, so the first check waits CHECK_INTERVAL_MS like every
  // later one; stamped before the request, so a check in flight blocks others.
  const lastCheck = useRef(Date.now());

  const check = useCallback(async () => {
    const now = Date.now();
    if (!isPageVisible() || now - lastCheck.current < CHECK_INTERVAL_MS) return;
    lastCheck.current = now;
    const served = await fetchServedScripts();
    // A failed check shows nothing and leaves an earlier finding alone.
    if (served.size === 0) return;
    setNewKey(isNewVersion(running, served) ? scriptKey(served) : null);
  }, [running]);

  useEffect(() => {
    const onVisible = () => void check();
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [check]);

  const show = newKey !== null && newKey !== dismissedKey;

  return (
    <div role="status" aria-live="polite" className="update-notice-region">
      {show && (
        <div
          className="update-notice"
          style={{
            background: token.colorBgElevated,
            border: `1px solid ${token.colorBorderSecondary}`,
            boxShadow: token.boxShadowSecondary,
            borderRadius: token.borderRadiusLG,
          }}
        >
          <Typography.Text>{UPDATE_NOTICE_TEXT}</Typography.Text>
          <Space size={8}>
            <Button size="small" onClick={() => setDismissedKey(newKey)}>Later</Button>
            <Button size="small" type="primary" onClick={() => window.location.reload()}>Reload</Button>
          </Space>
        </div>
      )}
    </div>
  );
}
