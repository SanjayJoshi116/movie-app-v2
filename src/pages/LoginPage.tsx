import React from "react";
import { Form, Input, Button, Typography, App, Alert } from "antd";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { AxiosError } from "axios";
import { useAuth } from "../context/AuthContext";
import { postLoginPath } from "../utils/postLoginPath";
import { CONNECTION_ERROR } from "../utils/apiError";
import { usePageTitle } from "../hooks/usePageTitle";
import { AuthStage } from "../components/AuthStage";
import { formatWait, parseRetryAfter } from "../utils/retryWait";
import { usePublicConfig } from "../hooks/usePublicConfig";

/** The per-IP throttle never asks for more than this; a reset doesn't lift it. */
const RESET_HINT_MIN_SECONDS = 60;
const TICK_MS = 30_000;

interface LockNotice {
  endsAt: number;
  /** The wait as first stated: decides the reset hint, which a countdown mustn't drop. */
  seconds: number;
}

/**
 * A 429's stated wait, kept on the page until it passes. Recomputed from the
 * stored end time on each tick, so a throttled background timer is late by at
 * most a tick, never wrong. Under a minute it ticks each second, since the
 * text shows seconds there.
 */
function useLockNotice() {
  const [notice, setNotice] = React.useState<LockNotice | null>(null);
  const [now, setNow] = React.useState(() => Date.now());
  const left = notice ? notice.endsAt - now : 0;
  const expired = notice !== null && left <= 0;
  const underMinute = left < 60_000;
  React.useEffect(() => {
    if (expired) setNotice(null);
  }, [expired]);
  React.useEffect(() => {
    if (!notice) return;
    // An interval, re-armed only when the text switches to seconds.
    const timer = window.setInterval(() => setNow(Date.now()), underMinute ? 1000 : TICK_MS);
    return () => window.clearInterval(timer);
  }, [notice, underMinute]);
  const show = React.useCallback((seconds: number) => {
    const start = Date.now();
    setNow(start);
    setNotice({ seconds, endsAt: start + seconds * 1000 });
  }, []);
  const clear = React.useCallback(() => setNotice(null), []);
  return { notice: notice && left > 0 ? { ...notice, secondsLeft: left / 1000 } : null, show, clear };
}

export default function LoginPage() {
  usePageTitle("Sign In");
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [loading, setLoading] = React.useState(false);
  const lock = useLockNotice();
  const { registration } = usePublicConfig();
  const from = postLoginPath(location.state);
  // Focus after the failed attempt's re-render has re-enabled the field: a
  // timeout could run before that commit, and a disabled input ignores focus().
  const refocusPassword = React.useRef(false);
  React.useEffect(() => {
    if (!loading && refocusPassword.current) {
      refocusPassword.current = false;
      form.getFieldInstance("password")?.focus();
    }
  }, [loading, form]);

  const onFinish = async (values: { username: string; password: string }) => {
    const username = values.username.trim();
    setLoading(true);
    try {
      await login(username, values.password);
      navigate(from, { replace: true });
    } catch (err) {
      const status = (err as AxiosError).response?.status;
      form.setFieldsValue({ username, password: "" });
      const wait = status === 429 ? parseRetryAfter((err as AxiosError).response?.headers?.["retry-after"]) : null;
      if (wait !== null) {
        lock.show(wait);
      } else if (status === 429) {
        message.error("Too many login attempts. Please wait a moment and try again.");
      } else if (status === 400 || status === 401) {
        message.error("Invalid username or password.");
      } else {
        message.error(CONNECTION_ERROR);
      }
      if (wait === null) lock.clear();
      refocusPassword.current = true;
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthStage title="Sign In">
      {lock.notice && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message={`Too many login attempts. Try again in ${formatWait(lock.notice.secondsLeft)}.`}
          description={
            lock.notice.seconds > RESET_HINT_MIN_SECONDS ? (
              <>
                Resetting your password lets you sign in straight away.{" "}
                <Link to="/forgot-password">Reset your password</Link>
              </>
            ) : undefined
          }
        />
      )}
      <Form
        form={form}
        layout="vertical"
        onFinish={onFinish}
        requiredMark={false}
        onValuesChange={(changed: { username?: string }) => {
          // The notice belongs to the username it was shown for.
          if ("username" in changed) lock.clear();
        }}
      >
        <Form.Item name="username" label="Username" rules={[{ required: true, message: "Enter your username" }]}>
          <Input size="large" autoComplete="username" autoFocus disabled={loading} />
        </Form.Item>
        <Form.Item name="password" label="Password" rules={[{ required: true, message: "Enter your password" }]}>
          <Input.Password size="large" autoComplete="current-password" disabled={loading} />
        </Form.Item>
        <Form.Item>
          {/* disabled as well as loading: login-page spec locks the button, and
              antd's loading state alone isn't exposed as disabled. */}
          <Button type="primary" htmlType="submit" block size="large" loading={loading} disabled={loading}>
            Sign In
          </Button>
        </Form.Item>
      </Form>
      <Typography.Text type="secondary" style={{ display: "block", textAlign: "center", marginBottom: 8 }}>
        <Link to="/forgot-password">Forgot password?</Link>
      </Typography.Text>
      {registration === "open" && (
        <Typography.Text type="secondary" style={{ display: "block", textAlign: "center" }}>
          No account?{" "}
          <Link to="/register">Register</Link>
        </Typography.Text>
      )}
    </AuthStage>
  );
}
