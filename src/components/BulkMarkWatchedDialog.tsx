import { useState } from "react";
import { Modal, Typography } from "antd";
import { useWatchedContext } from "../context/WatchedContext";
import { useToast } from "../hooks/useToast";
import { bulkImport, sessionGuard, SessionEndedError } from "../api/userApi";
import { getApiError, IMPORT_REFRESH_ERROR } from "../utils/apiError";
import { bulkWatchEntries, lookupRuntimes, type BulkWatchTitle } from "../utils/bulkMarkWatched";
import { notAddedParts } from "../utils/importSummary";
import { FONT_SIZE } from "../constants/typography";

interface Props {
  open: boolean;
  titles: BulkWatchTitle[];
  onClose: () => void;
  /** After a run that wrote (the page leaves select mode). */
  onDone: () => void;
}

/**
 * Marks a selection watched together (library-bulk-actions, mark-watched's
 * bulk exception): looks up each title's runtime at the paced rate, then one
 * watched bulk import (one request per 500, already-watched titles skipped).
 * Holds while it runs; a sign-out mid-run ends it without a write or message.
 */
export function BulkMarkWatchedDialog({ open, titles, onClose, onDone }: Props) {
  const { reload } = useWatchedContext();
  const { showSuccess, showError } = useToast();
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  const run = async () => {
    if (running || titles.length === 0) return;
    const guard = sessionGuard();
    setRunning(true);
    try {
      const runtimes = await lookupRuntimes(titles, (done, total) => setProgress({ done, total }), () => !guard.isCurrent());
      guard.check();
      setProgress(null);
      const result = await bulkImport("watched", bulkWatchEntries(titles, runtimes), { guard });
      guard.check();
      const refreshed = await reload().then(() => true, () => false);
      guard.check();

      const noRuntime = runtimes.filter((r) => r === undefined).length;
      const parts = [`${result.added} marked watched`];
      if (result.skipped > 0) parts.push(`${result.skipped} already watched`);
      parts.push(...notAddedParts(result, "watched"));
      if (result.failed > 0) parts.push(`${result.failed} failed`);
      if (noRuntime > 0) parts.push(`${noRuntime} without a runtime`);
      const text = `${parts.join(", ")}.`;
      (result.failed > 0 || result.overLimit > 0 ? showError : showSuccess)(text);
      if (!refreshed && result.added > 0) showError(IMPORT_REFRESH_ERROR);
    } catch (err) {
      if (err instanceof SessionEndedError) return;
      showError(getApiError(err, "Couldn't mark these titles watched. Please try again."));
      return;
    } finally {
      if (guard.isCurrent()) {
        setRunning(false);
        setProgress(null);
      }
    }
    onDone();
    onClose();
  };

  const count = titles.length === 1 ? "1 title" : `${titles.length} titles`;
  return (
    <Modal
      title="Mark watched"
      open={open}
      onOk={run}
      okText={`Mark ${count} watched`}
      confirmLoading={running}
      onCancel={running ? undefined : onClose}
      cancelButtonProps={{ disabled: running }}
      closable={!running}
      maskClosable={!running}
      keyboard={!running}
      destroyOnHidden
    >
      <Typography.Paragraph style={{ fontSize: FONT_SIZE.body }}>
        Records {count} as watched now. Each runtime comes from TMDB; the platform is left empty. Titles already
        watched are skipped.
      </Typography.Paragraph>
      {progress && progress.total > 0 && (
        <Typography.Text type="secondary" role="status" style={{ display: "block", fontSize: FONT_SIZE.caption }}>
          Looking up runtimes: {progress.done} / {progress.total}
        </Typography.Text>
      )}
    </Modal>
  );
}
