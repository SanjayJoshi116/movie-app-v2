import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, Button, Modal, Space, Spin, Typography } from "antd";
import axios from "axios";
import {
  bulkImport,
  getTmdbLibraryPage,
  sessionGuard,
  SessionEndedError,
  type BulkImportEntry,
  type BulkImportResult,
} from "../api/userApi";
import { useAppContext } from "../context/useAppContext";
import { useToast } from "../hooks/useToast";
import { getApiError, IMPORT_REFRESH_ERROR } from "../utils/apiError";
import { notAddedParts } from "../utils/importSummary";
import {
  countRatings,
  countWatchlist,
  newTmdbLibraryRead,
  ratedItems,
  readTmdbLibrary,
  watchlistItems,
  type TmdbLibraryRead,
} from "../utils/tmdbLibraryReader";
import { titleKey } from "../utils/titleKey";

const { Paragraph, Text } = Typography;

interface Props {
  open: boolean;
  onClose: () => void;
  /** Told while the import writes, so the dialog that opened this one holds too. */
  onBusyChange?: (busy: boolean) => void;
  /** Told when the server refuses the stored connection (it marks it as
   *  needing reconnect then), so a TMDB status on screen can catch up. */
  onConnectionRefused?: () => void;
}

type Step = "intro" | "reading" | "readFailed" | "summary" | "writing";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** One collection's line of the result: "Ratings: 40 added, 2 already rated". */
function resultLine(
  label: string,
  result: BulkImportResult,
  already: string,
  collection: "ratings" | "watchlist",
): string {
  const parts = [`${result.added} added`, `${result.skipped} ${already}`, ...notAddedParts(result, collection)];
  if (result.failed > 0) parts.push(`${result.failed} failed`);
  return `${label}: ${parts.join(", ")}`;
}

/**
 * Brings the connected TMDB account's ratings and watchlist into the library
 * (tmdb-library-import): reads every page first, shows what was found, and
 * writes only on confirmation, through the same add-only bulk endpoints as the
 * other imports. Nothing is written when reading fails or is cancelled.
 */
const TmdbImportModal = ({ open, onClose, onBusyChange, onConnectionRefused }: Props) => {
  const { showSuccess, showError } = useToast();
  const { getRating, watchlist: libraryWatchlist, reloadRatings, reloadWatchlist } = useAppContext();
  const [step, setStep] = useState<Step>("intro");
  const [found, setFound] = useState({ ratings: 0, watchlist: 0 });
  const [readError, setReadError] = useState("");
  const [needsConnect, setNeedsConnect] = useState(false);
  const readRef = useRef<TmdbLibraryRead>(newTmdbLibraryRead());
  // Bumped by a cancel or close: a read started before it stops and applies nothing.
  const runRef = useRef(0);

  const writing = step === "writing";
  useEffect(() => {
    onBusyChange?.(writing);
    return () => onBusyChange?.(false);
  }, [writing, onBusyChange]);

  // Bumping it stops a read in flight (cancel, close, unmount).
  const stopReads = useCallback(() => {
    runRef.current++;
  }, []);
  useEffect(() => {
    if (!open) stopReads();
    return stopReads;
  }, [open, stopReads]);

  const reset = () => {
    stopReads();
    readRef.current = newTmdbLibraryRead();
    setStep("intro");
    setFound({ ratings: 0, watchlist: 0 });
    setReadError("");
    setNeedsConnect(false);
  };

  const handleClose = () => {
    if (writing) return;
    reset();
    onClose();
  };

  /** Reads on from where the last attempt stopped (a fresh read starts at page one). */
  const read = async () => {
    const run = ++runRef.current;
    const guard = sessionGuard();
    const current = () => run === runRef.current && guard.isCurrent();
    setStep("reading");
    setReadError("");
    try {
      const outcome = await readTmdbLibrary(readRef.current, {
        fetchPage: async (kind, page) => (await getTmdbLibraryPage(kind, page)).data,
        shouldStop: () => !current(),
        onProgress: (r) => {
          if (current()) setFound({ ratings: countRatings(r), watchlist: countWatchlist(r) });
        },
      });
      if (outcome === "done" && current()) setStep("summary");
    } catch (err) {
      if (!current() || err instanceof SessionEndedError) return;
      // 409: no usable connection (none, or TMDB stopped accepting it).
      const refused = axios.isAxiosError(err) && err.response?.status === 409;
      setNeedsConnect(refused);
      if (refused) onConnectionRefused?.();
      setReadError(
        refused
          ? "TMDB isn't connected, or the connection needs reconnecting. Reconnect in Edit Profile, then try again."
          : getApiError(err, "Couldn't read your TMDB library. Nothing was imported."),
      );
      setStep("readFailed");
    }
  };

  const write = async () => {
    const guard = sessionGuard();
    const ratings: BulkImportEntry[] = ratedItems(readRef.current).map((t) => ({
      mediaId: t.mediaId,
      mediaType: t.mediaType,
      title: t.title,
      userRating: t.userRating,
    }));
    const watchlist: BulkImportEntry[] = watchlistItems(readRef.current).map((t) => ({
      mediaId: t.mediaId,
      mediaType: t.mediaType,
      title: t.title,
      posterPath: t.posterPath,
      // Unknown stays unset, so the server keeps its default instead of a made-up 0.
      ...(t.voteAverage === null ? {} : { voteAverage: t.voteAverage }),
    }));
    setStep("writing");
    try {
      const rated = await bulkImport("ratings", ratings, { guard });
      const listed = await bulkImport("watchlist", watchlist, { guard });
      guard.check();
      // The entries are saved even if a reload fails; only what's on screen is stale.
      const reloads = await Promise.all([
        rated.added > 0 ? reloadRatings().then(() => true, () => false) : true,
        listed.added > 0 ? reloadWatchlist().then(() => true, () => false) : true,
      ]);
      guard.check();
      const text = [
        ...(ratings.length ? [resultLine("Ratings", rated, "already rated", "ratings")] : []),
        ...(watchlist.length ? [resultLine("Watchlist", listed, "already on it", "watchlist")] : []),
      ].join(". ");
      const incomplete = rated.failed + listed.failed + rated.overLimit + listed.overLimit > 0;
      if (incomplete) {
        showError(`Import finished. ${text}.`);
        setStep("summary"); // stays open with what was found
      } else {
        showSuccess(`Import complete. ${text}.`);
        reset();
        onClose();
      }
      if (reloads.includes(false)) showError(IMPORT_REFRESH_ERROR);
    } catch (err) {
      // Signed out mid-import: nothing more is written, shown or reloaded.
      if (err instanceof SessionEndedError) return;
      showError(getApiError(err, "Couldn't import from TMDB. Try again."));
      if (guard.isCurrent()) setStep("summary");
    }
  };

  // Only on the summary: the read is complete there, and the progress
  // re-renders while reading don't show these.
  const showsSummary = step === "summary" || writing;
  const { alreadyRated, alreadyListed } = useMemo(() => {
    if (!showsSummary) return { alreadyRated: 0, alreadyListed: 0 };
    const listed = new Set(libraryWatchlist.map((t) => titleKey(t.id, t.type)));
    return {
      alreadyRated: ratedItems(readRef.current).filter((t) => !!getRating(t.mediaId, t.mediaType)).length,
      alreadyListed: watchlistItems(readRef.current).filter((t) => listed.has(titleKey(t.mediaId, t.mediaType)))
        .length,
    };
  }, [showsSummary, libraryWatchlist, getRating]);
  const total = found.ratings + found.watchlist;
  const foundText = `${plural(found.ratings, "rating", "ratings")} and ${plural(found.watchlist, "watchlist title", "watchlist titles")}`;

  return (
    <Modal
      title="Import from TMDB"
      open={open}
      // A running write can't be closed, so it can't be started twice at once.
      onCancel={writing ? undefined : handleClose}
      maskClosable={!writing}
      keyboard={!writing}
      closable={!writing}
      footer={null}
      destroyOnHidden
      width={460}
      style={{ maxWidth: "calc(100vw - 32px)" }}
    >
      {step === "intro" && (
        <>
          <Paragraph>
            Bring the ratings and watchlist from your TMDB account into CINE DB. You'll see what was found before
            anything is added.
          </Paragraph>
          <Paragraph type="secondary">
            Titles you've already rated or listed here stay as they are. Rated titles aren't marked as watched, because
            TMDB doesn't record when you watched them.
          </Paragraph>
          <Space style={{ width: "100%", justifyContent: "flex-end" }}>
            <Button onClick={handleClose}>Not now</Button>
            <Button type="primary" onClick={read}>
              Read my TMDB library
            </Button>
          </Space>
        </>
      )}

      {step === "reading" && (
        <>
          <Space align="center" size={12} style={{ marginBottom: 16 }}>
            <Spin />
            <Text role="status">Reading your TMDB library: {foundText} so far</Text>
          </Space>
          <Paragraph type="secondary">A large account takes a few minutes. Nothing is added until you confirm.</Paragraph>
          <Space style={{ width: "100%", justifyContent: "flex-end" }}>
            <Button onClick={handleClose}>Cancel</Button>
          </Space>
        </>
      )}

      {step === "readFailed" && (
        <>
          <Alert type="error" showIcon message={readError} style={{ marginBottom: 12 }} />
          <Paragraph type="secondary">
            Nothing was added. {total > 0 ? `${foundText} read so far are kept for a retry.` : ""}
          </Paragraph>
          <Space style={{ width: "100%", justifyContent: "flex-end" }}>
            <Button onClick={handleClose}>Close</Button>
            {!needsConnect && (
              <Button type="primary" onClick={read}>
                Retry
              </Button>
            )}
          </Space>
        </>
      )}

      {showsSummary && (
        <>
          {total === 0 ? (
            <Paragraph>Your TMDB account has no ratings and an empty watchlist, so there is nothing to import.</Paragraph>
          ) : (
            <>
              <Paragraph>
                Found <Text strong>{foundText}</Text> on TMDB.
              </Paragraph>
              {alreadyRated + alreadyListed > 0 && (
                <Paragraph type="secondary">
                  Already in your library and left unchanged: {plural(alreadyRated, "rating", "ratings")},{" "}
                  {plural(alreadyListed, "watchlist title", "watchlist titles")}.
                </Paragraph>
              )}
            </>
          )}
          <Space style={{ width: "100%", justifyContent: "flex-end" }}>
            <Button onClick={handleClose} disabled={writing}>
              {total === 0 ? "Close" : "Cancel"}
            </Button>
            {total > 0 && (
              <Button type="primary" loading={writing} onClick={write}>
                Import {plural(total, "title", "titles")}
              </Button>
            )}
          </Space>
        </>
      )}
    </Modal>
  );
};

export default TmdbImportModal;
