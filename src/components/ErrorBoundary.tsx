import React, { Component, ReactNode, useEffect, useRef, useState } from "react";
import { Result, Button, Typography, Input, Space } from "antd";
import type { TextAreaRef } from "antd/es/input/TextArea";
import { useInRouterContext, useLocation, useNavigate, useParams } from "react-router-dom";
import { useToast } from "../hooks/useToast";
import { goBack } from "../utils/goBack";
import { crashReport } from "../utils/crashReport";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("[ErrorBoundary]", error, info.componentStack);
  }

  /** Renders the children again; the route fallback calls it when the address changes. */
  reset = () => this.setState({ hasError: false, error: null });

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback;
      return <DefaultErrorFallback error={this.state.error} onReset={this.reset} />;
    }
    return this.props.children;
  }
}

function DefaultErrorFallback({ error, onReset }: { error: Error | null; onReset: () => void }) {
  // The root boundary (index.tsx) sits outside the router, where the router
  // hooks would throw: it keeps Refresh only (crash-screen-actions).
  return useInRouterContext()
    ? <RouteErrorFallback error={error} onReset={onReset} />
    : <ErrorResult error={error} />;
}

function ErrorResult({ error, actions, children }: { error: Error | null; actions?: ReactNode; children?: ReactNode }) {
  const isDev = process.env.NODE_ENV === "development";
  return (
    <Result
      status="error"
      title="Something went wrong"
      subTitle="We could not load this section. Try refreshing the page."
      extra={
        <Space wrap style={{ justifyContent: "center" }}>
          {actions}
          <Button type="primary" onClick={() => window.location.reload()}>
            Refresh
          </Button>
        </Space>
      }
    >
      {isDev && error && (
        <Typography.Text code style={{ display: "block", marginTop: 12 }}>
          {error.message}
        </Typography.Text>
      )}
      {children}
    </Result>
  );
}

/**
 * A page's error screen (crash-screen-actions): Go back (to the page the user
 * came from, or Home, never out of the app), Copy details (a report with the
 * route's pattern and no address values; shown as selectable text when the
 * clipboard refuses) and Refresh. Rendered inside the matched route, so
 * useParams() has that route's values to swap out. Any address change clears
 * the error, including one that keeps the pathname (App keys <Routes> on the
 * pathname only, so this boundary would otherwise stay on the error).
 */
function RouteErrorFallback({ error, onReset }: { error: Error | null; onReset: () => void }) {
  const navigate = useNavigate();
  const location = useLocation();
  const params = useParams();
  const { showSuccess } = useToast();
  const [shownReport, setShownReport] = useState<string | null>(null);
  const areaRef = useRef<TextAreaRef>(null);

  useEffect(() => {
    if (shownReport !== null) areaRef.current?.resizableTextArea?.textArea.select();
  }, [shownReport]);

  const crashedAt = useRef(location.key);
  useEffect(() => {
    if (location.key !== crashedAt.current) onReset();
  }, [location.key, onReset]);

  const rawFrom = (location.state as { from?: unknown } | null)?.from;
  const from = typeof rawFrom === "string" ? rawFrom : null;
  // Go back is offered only where it leads to another page: never back onto
  // this one, and not to the /home fallback from /home itself.
  const historyIdx = (window.history.state as { idx?: number } | null)?.idx;
  const canGoBack = from
    ? from !== location.pathname + location.search
    : (typeof historyIdx === "number" && historyIdx > 0) || location.pathname !== "/home";

  const copy = async () => {
    const report = crashReport(error, location.pathname, params);
    try {
      if (!window.isSecureContext || !navigator.clipboard?.writeText) throw new Error("no clipboard");
      await navigator.clipboard.writeText(report);
      setShownReport(null);
      showSuccess("Details copied");
    } catch {
      setShownReport(report);
    }
  };

  return (
    <ErrorResult
      error={error}
      actions={
        <>
          {canGoBack && (
            <Button onClick={() => goBack(navigate, { from, fallback: "/home" })}>Go back</Button>
          )}
          <Button onClick={() => void copy()}>Copy details</Button>
        </>
      }
    >
      {shownReport !== null && (
        <div style={{ maxWidth: 520, margin: "16px auto 0", textAlign: "left" }}>
          <label htmlFor="error-details">
            <Typography.Text type="secondary">Error details</Typography.Text>
          </label>
          <Input.TextArea
            id="error-details"
            ref={areaRef}
            readOnly
            value={shownReport}
            autoSize={{ minRows: 4, maxRows: 8 }}
            style={{ marginTop: 4 }}
          />
        </div>
      )}
    </ErrorResult>
  );
}

export default ErrorBoundary;
