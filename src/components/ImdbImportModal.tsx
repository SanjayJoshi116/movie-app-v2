import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { Alert, Button, Checkbox, Modal, Progress, Radio, Space, Typography } from "antd";
import { findByImdbId } from "../api/tmdb";
import { sessionGuard, SessionEndedError } from "../api/userApi";
import { FONT_SIZE } from "../constants/typography";
import { useAppContext } from "../context/useAppContext";
import { useLatestOnly } from "../hooks/useLatestOnly";
import { useToast } from "../hooks/useToast";
import { getApiError, IMPORT_REFRESH_ERROR } from "../utils/apiError";
import { imdbTitles, readImdbCsv, type ImdbFile, type ImdbKind, type ImdbLeftOut, type ImdbTitle } from "../utils/imdbCsv";
import { imdbTargets } from "../utils/imdbImport";
import {
  newImportRun, runImport, summarizeImport, type ImportCollection, type ImportOutcome, type ImportSummary,
} from "../utils/importRunner";
import { resultLine } from "../utils/importSummary";
import { LOOKUPS_PER_MINUTE } from "../utils/pacedLookup";
import { plural } from "../utils/plural";
import { pickFindResult, type FindMatch } from "../utils/findAnswer";

const { Paragraph, Text } = Typography;

interface Props {
  open: boolean;
  onClose: () => void;
  /** Told while the import runs, so the dialog that opened this one holds too. */
  onBusyChange?: (busy: boolean) => void;
}

type Step = "file" | "running" | "ended";

const LEFT_OUT: Record<ImdbLeftOut, [one: string, many: string]> = {
  episode: ["episode", "episodes"],
  game: ["game", "games"],
  podcast: ["podcast entry", "podcast entries"],
  duplicate: ["repeated title", "repeated titles"],
  noRating: ["title without a rating", "titles without a rating"],
  noId: ["row without an IMDb id", "rows without an IMDb id"],
};

const RESULT: Record<ImportCollection, [label: string, already: string]> = {
  ratings: ["Ratings", "already rated"],
  watched: ["Watched", "already watched"],
  watchlist: ["Watchlist", "already on it"],
};

const HEADLINE: Record<ImportOutcome, string> = {
  done: "Import finished",
  stopped: "Import stopped",
  unanswered: "Import paused: title lookups aren't getting an answer",
};

/** "Left out: 25 episodes, 2 games." */
function leftOutText(leftOut: Partial<Record<ImdbLeftOut, number>>): string {
  const parts = (Object.keys(LEFT_OUT) as ImdbLeftOut[])
    .flatMap((reason) => (leftOut[reason] ? [plural(leftOut[reason], ...LEFT_OUT[reason])] : []));
  return parts.length ? `Left out: ${parts.join(", ")}.` : "";
}

function estimateText(titles: number): string {
  const minutes = Math.ceil(titles / LOOKUPS_PER_MINUTE);
  return minutes <= 1 ? "This takes up to a minute." : `This takes about ${minutes} minutes.`;
}

/**
 * Brings an IMDb export into the library (imdb-import): the file alone gives
 * the counts to confirm, then each title is looked up by its IMDb id and
 * written in batches. Stop keeps what was added and Continue goes on from
 * there. Only adds; ratings aren't sent to TMDB.
 */
const ImdbImportModal = ({ open, onClose, onBusyChange }: Props) => {
  const { showError } = useToast();
  const { reloadRatings, reloadWatched, reloadWatchlist } = useAppContext();
  const [step, setStep] = useState<Step>("file");
  const [file, setFile] = useState<ImdbFile | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [kind, setKind] = useState<ImdbKind>("ratings");
  const [alsoWatched, setAlsoWatched] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [stopping, setStopping] = useState(false);
  const [result, setResult] = useState<{ outcome: ImportOutcome; summary: ImportSummary<ImdbTitle> } | null>(null);
  const runRef = useRef(newImportRun<ImdbTitle, FindMatch>([]));
  const stopRef = useRef(false);
  // Only the latest pick's parse is applied.
  const picks = useLatestOnly();

  const running = step === "running";
  useEffect(() => {
    onBusyChange?.(running);
    return () => onBusyChange?.(false);
  }, [running, onBusyChange]);

  // Leaving the page (Back, sign-out) ends the run; what it found is still written.
  useEffect(() => () => { stopRef.current = true; }, []);

  const handleClose = () => {
    if (running) return;
    picks.cancel();
    setStep("file");
    setFile(null);
    setFileError(null);
    setAlsoWatched(false);
    setResult(null);
    onClose();
  };

  const handleFile = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    if (!picked) return;
    const isLatest = picks.start();
    setFile(null);
    setFileError(null);
    setAlsoWatched(false);
    const reader = new FileReader();
    reader.onerror = () => {
      if (isLatest()) setFileError("Couldn't read that file.");
    };
    reader.onload = () => {
      if (!isLatest()) return; // a later pick (or a close) replaced it
      const read = readImdbCsv(String(reader.result ?? ""));
      if ("error" in read) {
        setFileError(read.error);
        return;
      }
      setFile(read.file);
      setKind(read.file.guess);
    };
    reader.readAsText(picked);
  };

  const run = async () => {
    const guard = sessionGuard();
    const importRun = runRef.current;
    const targets = imdbTargets(kind, alsoWatched);
    const addedBefore = summarizeImport(importRun, targets).totals;
    stopRef.current = false;
    setStopping(false);
    setStep("running");
    try {
      const outcome = await runImport(importRun, {
        lookup: async (title) => pickFindResult((await findByImdbId(title.imdbId)).data, title.type),
        targets,
        guard,
        shouldStop: () => stopRef.current,
        onProgress: (done, total) => setProgress({ done, total }),
      });
      const summary = summarizeImport(importRun, targets);
      // The entries are saved even if a reload fails; only what's on screen is stale.
      const reload = { ratings: reloadRatings, watched: reloadWatched, watchlist: reloadWatchlist };
      const reloads = await Promise.all(targets.map(({ collection }) => (
        (summary.totals[collection]?.added ?? 0) > (addedBefore[collection]?.added ?? 0)
          ? reload[collection]().then(() => true, () => false)
          : true
      )));
      guard.check();
      setResult({ outcome, summary });
      setStep("ended");
      if (reloads.includes(false)) showError(IMPORT_REFRESH_ERROR);
    } catch (err) {
      // Signed out mid-import: nothing more is written, shown or reloaded.
      if (err instanceof SessionEndedError) return;
      showError(getApiError(err, "Couldn't finish the import. Continue to try again."));
      if (guard.isCurrent()) {
        setResult({ outcome: "stopped", summary: summarizeImport(importRun, targets) });
        setStep("ended");
      }
    }
  };

  const start = (titles: ImdbTitle[]) => {
    runRef.current = newImportRun(titles);
    void run();
  };

  return (
    <Modal
      title="Import from IMDb"
      open={open}
      // A running import can't be closed, only stopped, so it can't run twice at once.
      onCancel={running ? undefined : handleClose}
      maskClosable={!running}
      keyboard={!running}
      closable={!running}
      footer={null}
      destroyOnHidden
      width={460}
      style={{ maxWidth: "calc(100vw - 32px)" }}
    >
      {step === "file" && (
        <FileStep
          file={file}
          error={fileError}
          kind={kind}
          alsoWatched={alsoWatched}
          onFile={handleFile}
          onKind={setKind}
          onAlsoWatched={setAlsoWatched}
          onCancel={handleClose}
          onStart={start}
        />
      )}

      {running && (
        <>
          <Paragraph style={{ marginBottom: 4 }}>
            Looked up {progress.done.toLocaleString()} of {plural(progress.total, "title", "titles")}
          </Paragraph>
          <Progress
            percent={progress.total ? Math.floor((progress.done / progress.total) * 100) : 0}
            aria-label="Titles looked up"
          />
          <Paragraph type="secondary">
            Keep this page open. Titles are added as they are found, and stay if you stop.
          </Paragraph>
          <Space style={{ width: "100%", justifyContent: "flex-end" }}>
            <Button loading={stopping} onClick={() => { stopRef.current = true; setStopping(true); }}>
              {stopping ? "Stopping" : "Stop"}
            </Button>
          </Space>
        </>
      )}

      {step === "ended" && result && (
        <ResultStep outcome={result.outcome} summary={result.summary} onClose={handleClose} onContinue={() => { void run(); }} />
      )}
    </Modal>
  );
};

interface FileStepProps {
  file: ImdbFile | null;
  error: string | null;
  kind: ImdbKind;
  alsoWatched: boolean;
  onFile: (e: ChangeEvent<HTMLInputElement>) => void;
  onKind: (kind: ImdbKind) => void;
  onAlsoWatched: (on: boolean) => void;
  onCancel: () => void;
  onStart: (titles: ImdbTitle[]) => void;
}

function FileStep({ file, error, kind, alsoWatched, onFile, onKind, onAlsoWatched, onCancel, onStart }: FileStepProps) {
  const missingRatings = !!file && kind === "ratings" && !file.hasRatings;
  // Not on the "also watched" toggle, which doesn't change what the file holds.
  const { titles, leftOut } = useMemo(
    () => (file && !missingRatings ? imdbTitles(file, kind) : { titles: [], leftOut: {} }),
    [file, kind, missingRatings],
  );
  const undated = titles.filter((t) => !t.day).length;
  const left = leftOutText(leftOut);
  return (
    <>
      <Paragraph>
        On IMDb, open your ratings or your watchlist, choose Export, and download the CSV file when it's ready.
      </Paragraph>
      <Paragraph type="secondary">
        Titles you've already rated, watched or listed here stay as they are. Nothing is sent to TMDB or IMDb.
      </Paragraph>
      <input type="file" accept=".csv" aria-label="IMDb export file" onChange={onFile} style={{ marginBottom: 16, maxWidth: "100%" }} />

      {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />}

      {file && (
        <>
          <div style={{ marginBottom: 16, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
            <Text id="imdb-import-kind">This file holds my</Text>
            <Radio.Group
              aria-labelledby="imdb-import-kind"
              value={kind}
              onChange={(e) => onKind(e.target.value)}
              options={[{ label: "Ratings", value: "ratings" }, { label: "Watchlist", value: "watchlist" }]}
            />
          </div>
          {missingRatings ? (
            <Alert
              type="error"
              showIcon
              message={'This file has no "Your Rating" column, so it can\'t be read as ratings.'}
              style={{ marginBottom: 16 }}
            />
          ) : (
            <>
              <Paragraph>
                {titles.length > 0 ? (
                  <><Text strong>{plural(titles.length, "title", "titles")}</Text> will be imported. {estimateText(titles.length)}</>
                ) : "There is nothing to import in this file."}
                {left && <><br /><Text type="secondary">{left}</Text></>}
              </Paragraph>
              {kind === "ratings" && titles.length > 0 && (
                <Paragraph>
                  <Checkbox checked={alsoWatched} onChange={(e) => onAlsoWatched(e.target.checked)}>
                    Also mark these titles as watched
                  </Checkbox>
                  <Text type="secondary" style={{ display: "block", fontSize: FONT_SIZE.caption, paddingLeft: 24 }}>
                    They count as watched on the day you rated them.
                    {undated > 0 && ` ${plural(undated, "title has", "titles have")} no usable day and will only be rated.`}
                  </Text>
                </Paragraph>
              )}
            </>
          )}
        </>
      )}

      <Space style={{ width: "100%", justifyContent: "flex-end" }}>
        <Button onClick={onCancel}>Cancel</Button>
        {titles.length > 0 && (
          <Button type="primary" onClick={() => onStart(titles)}>Import {plural(titles.length, "title", "titles")}</Button>
        )}
      </Space>
    </>
  );
}

interface ResultStepProps {
  outcome: ImportOutcome;
  summary: ImportSummary<ImdbTitle>;
  onClose: () => void;
  onContinue: () => void;
}

function ResultStep({ outcome, summary, onClose, onContinue }: ResultStepProps) {
  const { notFound, unanswered, unsaved, totals } = summary;
  const remaining = unanswered + unsaved > 0;
  const overLimit = Object.values(totals).some((t) => t.overLimit > 0);
  const lines = (Object.keys(RESULT) as ImportCollection[]).flatMap((collection) => {
    const total = totals[collection];
    const [label, already] = RESULT[collection];
    return total ? [resultLine(label, total, already, collection)] : [];
  });
  if (unanswered > 0) {
    lines.push(`${plural(unanswered, "title", "titles")} ${outcome === "done" ? "got no answer from TMDB" : "not looked up yet"}`);
  }
  if (unsaved > 0) lines.push(`${plural(unsaved, "title was", "titles were")} found but couldn't be saved`);
  return (
    <>
      <Alert
        type={remaining || overLimit ? "warning" : "success"}
        showIcon
        message={HEADLINE[outcome]}
        description={lines.map((line) => <div key={line}>{line}.</div>)}
        style={{ marginBottom: 16 }}
      />
      {notFound.length > 0 && (
        <>
          <Text id="imdb-import-not-found">{plural(notFound.length, "title isn't", "titles aren't")} on TMDB:</Text>
          <ul
            aria-labelledby="imdb-import-not-found"
            style={{ maxHeight: 200, overflowY: "auto", margin: "8px 0 16px", paddingLeft: 20 }}
          >
            {notFound.map((t) => (
              <li key={t.imdbId}>
                <a href={`https://www.imdb.com/title/${t.imdbId}/`} target="_blank" rel="noopener noreferrer">{t.name}</a>
              </li>
            ))}
          </ul>
        </>
      )}
      {/* "Done", not "Close": the corner X is already named Close. */}
      <Space style={{ width: "100%", justifyContent: "flex-end" }}>
        <Button type={remaining ? "default" : "primary"} onClick={onClose}>Done</Button>
        {remaining && (
          <Button type="primary" onClick={onContinue}>{outcome === "done" ? "Try these again" : "Continue"}</Button>
        )}
      </Space>
    </>
  );
}

export default ImdbImportModal;
