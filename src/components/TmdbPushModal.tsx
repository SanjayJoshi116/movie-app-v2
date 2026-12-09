import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Button, Modal, Space, Spin, Typography } from "antd";
import axios from "axios";
import { getTmdbLibraryPage, pushTmdbRatings, sessionGuard, SessionEndedError } from "../api/userApi";
import { useRatingsContext } from "../context/RatingsContext";
import { useToast } from "../hooks/useToast";
import { getApiError } from "../utils/apiError";
import {
  newTmdbLibraryRead, ratedItems, readTmdbLibrary, TMDB_RATED_KINDS, countRatings, type TmdbLibraryRead,
} from "../utils/tmdbLibraryReader";
import { newPushRun, pushRatings, ratingsToPush, PUSH_BATCH, type PushRun } from "../utils/tmdbRatingPusher";

const { Paragraph, Text } = Typography;

interface Props {
  open: boolean;
  onClose: () => void;
  /** Told while ratings are being sent, so Edit Profile holds too. */
  onBusyChange?: (busy: boolean) => void;
  /** Told when the server refuses the stored connection (now marked as needing reconnect). */
  onConnectionRefused?: () => void;
}

type Step = "intro" | "reading" | "readFailed" | "confirm" | "sending" | "sendFailed";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const RECONNECT = "TMDB isn't connected, or the connection needs reconnecting. Reconnect in Edit Profile, then try again.";

/**
 * Sends the app's ratings to the connected TMDB account (tmdb-rating-push):
 * reads the account's rated titles first, offers only what TMDB is missing or
 * rates differently, then sends them two per request, a second apart. The
 * server sends each title's stored score, so a re-rate during the run wins.
 */
const TmdbPushModal = ({ open, onClose, onBusyChange, onConnectionRefused }: Props) => {
  const { showSuccess, showError } = useToast();
  const { ratings, hasLoaded: ratingsLoaded } = useRatingsContext();
  const [step, setStep] = useState<Step>("intro");
  const [message, setMessage] = useState("");
  const [refused, setRefused] = useState(false);
  const [readCount, setReadCount] = useState(0);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const readRef = useRef<TmdbLibraryRead>(newTmdbLibraryRead(TMDB_RATED_KINDS));
  const pushRef = useRef<PushRun>(newPushRun([]));
  // Bumped by a cancel or close: work started before it stops and applies nothing.
  const runRef = useRef(0);

  const sending = step === "sending";
  useEffect(() => {
    onBusyChange?.(sending);
    return () => onBusyChange?.(false);
  }, [sending, onBusyChange]);

  const stop = useCallback(() => { runRef.current++; }, []);
  useEffect(() => {
    if (!open) stop();
    return stop;
  }, [open, stop]);

  const reset = () => {
    stop();
    readRef.current = newTmdbLibraryRead(TMDB_RATED_KINDS);
    pushRef.current = newPushRun([]);
    setStep("intro");
    setMessage("");
    setRefused(false);
    setReadCount(0);
    setProgress({ done: 0, total: 0 });
  };

  const handleClose = () => {
    if (sending) return;
    reset();
    onClose();
  };

  const refuse = () => {
    setRefused(true);
    setMessage(RECONNECT);
    onConnectionRefused?.();
  };

  /** Reads TMDB's rated titles, then works out what to send. */
  const read = async () => {
    const run = ++runRef.current;
    const guard = sessionGuard();
    const current = () => run === runRef.current && guard.isCurrent();
    setStep("reading");
    setMessage("");
    try {
      const outcome = await readTmdbLibrary(readRef.current, {
        fetchPage: async (kind, page) => (await getTmdbLibraryPage(kind, page)).data,
        shouldStop: () => !current(),
        onProgress: (r) => { if (current()) setReadCount(countRatings(r)); },
      });
      if (outcome !== "done" || !current()) return;
      const titles = ratingsToPush(Object.values(ratings), ratedItems(readRef.current));
      pushRef.current = newPushRun(titles);
      setProgress({ done: 0, total: titles.length });
      setStep("confirm");
    } catch (err) {
      if (!current() || err instanceof SessionEndedError) return;
      if (axios.isAxiosError(err) && err.response?.status === 409) refuse();
      else setMessage(getApiError(err, "Couldn't read your TMDB ratings. Nothing was sent."));
      setStep("readFailed");
    }
  };

  /** Sends from where the last attempt stopped. */
  const send = async () => {
    const run = ++runRef.current;
    const guard = sessionGuard();
    const current = () => run === runRef.current && guard.isCurrent();
    setStep("sending");
    setMessage("");
    try {
      const outcome = await pushRatings(pushRef.current, {
        push: async (items) => (await pushTmdbRatings(items)).data,
        shouldStop: () => !current(),
        onProgress: (r) => { if (current()) setProgress({ done: r.next, total: r.titles.length }); },
      });
      if (!current()) return;
      const { sent, skipped, failed } = pushRef.current.counts;
      const parts = [`${sent} sent`];
      if (skipped > 0) parts.push(`${skipped} no longer rated`);
      if (failed > 0) parts.push(`${failed} failed`);
      if (outcome === "refused") {
        refuse();
        setStep("sendFailed");
        if (sent > 0) showError(`Stopped: ${parts.join(", ")}.`);
        return;
      }
      if (outcome !== "done") return;
      (failed > 0 ? showError : showSuccess)(`Ratings sent to TMDB: ${parts.join(", ")}.`);
      reset();
      onClose();
    } catch (err) {
      // Signed out mid-run: nothing more is sent or shown.
      if (!current() || err instanceof SessionEndedError) return;
      setMessage(getApiError(err, "TMDB is busy. Try again in a minute; the run continues where it stopped."));
      setStep("sendFailed");
    }
  };

  const toSend = pushRef.current.titles.length;
  return (
    <Modal
      title="Send ratings to TMDB"
      open={open}
      // A running push can't be closed, so it can't be started twice at once.
      onCancel={sending ? undefined : handleClose}
      maskClosable={!sending}
      keyboard={!sending}
      closable={!sending}
      footer={null}
      destroyOnHidden
      width={460}
      style={{ maxWidth: "calc(100vw - 32px)" }}
    >
      {step === "intro" && (
        <>
          <Paragraph>
            Send the ratings you have in CINE DB to your TMDB account. Your TMDB ratings are checked first, and only
            ratings TMDB is missing or holds with a different score are sent.
          </Paragraph>
          <Paragraph type="secondary">Ratings that are only on TMDB stay as they are.</Paragraph>
          {!ratingsLoaded && <Alert type="warning" showIcon message="Your ratings are still loading." style={{ marginBottom: 12 }} />}
          <Space style={{ width: "100%", justifyContent: "flex-end" }}>
            <Button onClick={handleClose}>Not now</Button>
            <Button type="primary" onClick={read} disabled={!ratingsLoaded}>
              Check my TMDB ratings
            </Button>
          </Space>
        </>
      )}

      {step === "reading" && (
        <>
          <Space align="center" size={12} style={{ marginBottom: 16 }}>
            <Spin />
            <Text role="status">Checking your TMDB ratings: {plural(readCount, "rating", "ratings")} so far</Text>
          </Space>
          <Space style={{ width: "100%", justifyContent: "flex-end" }}>
            <Button onClick={handleClose}>Cancel</Button>
          </Space>
        </>
      )}

      {step === "readFailed" && (
        <>
          <Alert type="error" showIcon message={message} style={{ marginBottom: 12 }} />
          <Space style={{ width: "100%", justifyContent: "flex-end" }}>
            <Button onClick={handleClose}>Close</Button>
            {!refused && <Button type="primary" onClick={read}>Retry</Button>}
          </Space>
        </>
      )}

      {step === "confirm" && (
        <>
          <Paragraph>
            {toSend === 0
              ? "Your ratings are already in sync with TMDB. There is nothing to send."
              : `${plural(toSend, "rating", "ratings")} to send. This takes about ${Math.max(1, Math.ceil(toSend / PUSH_BATCH))} seconds.`}
          </Paragraph>
          <Space style={{ width: "100%", justifyContent: "flex-end" }}>
            <Button onClick={handleClose}>{toSend === 0 ? "Close" : "Cancel"}</Button>
            {toSend > 0 && (
              <Button type="primary" onClick={send}>
                Send {plural(toSend, "rating", "ratings")}
              </Button>
            )}
          </Space>
        </>
      )}

      {step === "sending" && (
        <Space align="center" size={12}>
          <Spin />
          <Text role="status">Sending ratings to TMDB: {progress.done} / {progress.total}</Text>
        </Space>
      )}

      {step === "sendFailed" && (
        <>
          <Alert type="error" showIcon message={message} style={{ marginBottom: 12 }} />
          <Paragraph type="secondary">
            {progress.done} of {progress.total} done.
          </Paragraph>
          <Space style={{ width: "100%", justifyContent: "flex-end" }}>
            <Button onClick={handleClose}>Close</Button>
            {!refused && <Button type="primary" onClick={send}>Resume</Button>}
          </Space>
        </>
      )}
    </Modal>
  );
};

export default TmdbPushModal;
