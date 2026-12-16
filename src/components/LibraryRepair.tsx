import { useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Button, Popconfirm, Space, Typography } from "antd";
import { ClockCircleOutlined, PictureOutlined } from "@ant-design/icons";
import {
  pinWatchedZone, refreshPosters, SessionEndedError, sessionGuard, SNAPSHOT_BULK_MAX, type PosterFix,
} from "../api/userApi";
import { AbandonedContext } from "../context/AbandonedContext";
import { useListsContext } from "../context/useListsContext";
import { useWatchedContext } from "../context/WatchedContext";
import { useWatchlistContext } from "../context/WatchlistContext";
import { useToast } from "../hooks/useToast";
import type { MediaType } from "../types";
import { getApiError } from "../utils/apiError";
import { deviceTimeZone } from "../utils/formatDate";
import { lookupImportPosters } from "../utils/importPosters";
import { plural } from "../utils/plural";
import { titleKey } from "../utils/titleKey";
import { ImportProgress } from "./ImportProgress";

const REFRESH_ERROR = "Saved, but couldn't refresh your library. Reload the page to see the changes.";

interface TitleRow {
  id: number;
  type: MediaType;
  posterPath: string | null;
}

/** What a poster run did. The parts that are 0 go unsaid. */
function posterReport(found: number, none: number, failed: number): string {
  return [
    found > 0 && `Found posters for ${plural(found, "title", "titles")}.`,
    none > 0 && `${plural(none, "title has", "titles have")} no poster on TMDB.`,
    failed > 0 && `${plural(failed, "title", "titles")} couldn't be looked up. Try again later.`,
  ].filter(Boolean).join(" ");
}

interface Props {
  /** The section's heading, shown only when there is something to repair. */
  header: ReactNode;
  /** Another change is being saved in this dialog. */
  disabled: boolean;
  /** Holds Edit Profile open while a repair runs. */
  onBusyChange: (busy: boolean) => void;
}

/**
 * Edit Profile's "Repair library" section (library-repair): titles without a
 * poster and watches without a time zone, each with its count and one button.
 * Renders nothing when neither exists. A collection that hasn't loaded adds
 * nothing: its gaps aren't known yet.
 */
export function LibraryRepair({ header, disabled, onBusyChange }: Props) {
  const watchlist = useWatchlistContext();
  const watched = useWatchedContext();
  const listsCtx = useListsContext();
  // Read directly: this dialog's tests render without the shelf's provider.
  const shelf = useContext(AbandonedContext);
  const { showSuccess, showError } = useToast();
  const [running, setRunning] = useState<"posters" | "zones" | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [report, setReport] = useState<string | null>(null);

  useEffect(() => {
    onBusyChange(running !== null);
    return () => onBusyChange(false);
  }, [running, onBusyChange]);

  // Undefined until loaded.
  const watchlistRows = watchlist.hasLoaded ? watchlist.watchlist : undefined;
  const watchedRows = watched.hasLoaded ? watched.watchedList : undefined;
  const lists = !listsCtx.isLoading && listsCtx.error == null ? listsCtx.lists : undefined;
  const shelfRows = shelf?.hasLoaded ? shelf.abandoned : undefined;

  // Each title once, however many collections hold it.
  const posterless = useMemo(() => {
    const titles = new Map<string, { mediaId: number; type: MediaType }>();
    const collect = (rows: TitleRow[] = []) => {
      for (const row of rows) {
        if (!row.posterPath) titles.set(titleKey(row.id, row.type), { mediaId: row.id, type: row.type });
      }
    };
    collect(watchlistRows);
    collect(watchedRows);
    lists?.forEach((l) => collect(l.items));
    collect(shelfRows);
    return [...titles.values()];
  }, [watchlistRows, watchedRows, lists, shelfRows]);

  const zoneless = useMemo(() => watchedRows?.filter((w) => !w.watchedTz).length ?? 0, [watchedRows]);
  const zone = deviceTimeZone();

  const repairPosters = async () => {
    // Checked before every write: after a sign-out, and a sign-in as someone
    // else in this tab, the rest must not land in that account.
    const guard = sessionGuard();
    setRunning("posters");
    setReport(null);
    const saved = new Set<string>();
    let none = 0;
    let failed = 0;
    let writeError: unknown = null;
    try {
      // Each part is saved before the next lookup, so a run cut short keeps
      // what it found.
      for (let i = 0; i < posterless.length; i += SNAPSHOT_BULK_MAX) {
        const part = posterless.slice(i, i + SNAPSHOT_BULK_MAX);
        const looked = await lookupImportPosters(
          part,
          (done) => setProgress({ done: i + done, total: posterless.length }),
          () => !guard.isCurrent(),
        );
        guard.check();
        const fixes: PosterFix[] = part.flatMap((t, j) => {
          const posterPath = looked.found[j]!.posterPath;
          return posterPath ? [{ mediaId: t.mediaId, mediaType: t.type, posterPath }] : [];
        });
        if (fixes.length > 0) await refreshPosters(fixes);
        guard.check();
        fixes.forEach((f) => saved.add(titleKey(f.mediaId, f.mediaType)));
        failed += looked.failed;
        none += looked.missing - looked.failed;
        // A whole part without an answer: TMDB is down, and going on would hold
        // the dialog open for every title left.
        if (looked.failed === part.length) {
          failed += posterless.length - (i + part.length);
          break;
        }
      }
    } catch (err) {
      if (err instanceof SessionEndedError || !guard.isCurrent()) return;
      writeError = err;
    }
    setProgress(null);
    // Every collection holding a saved title, since any copy may have changed,
    // and those whose titles aren't known.
    const changed = (rows: TitleRow[] | undefined) => !rows || rows.some((r) => saved.has(titleKey(r.id, r.type)));
    const refreshed = saved.size === 0 || await Promise.all([
      changed(watchlistRows) && watchlist.reload(),
      changed(watchedRows) && watched.reload(),
      changed(lists?.flatMap((l) => l.items)) && listsCtx.reloadLists(),
      changed(shelfRows) && shelf?.reload(),
    ]).then(() => true, () => false);
    if (!guard.isCurrent()) return;
    setRunning(null);
    if (writeError) {
      showError(getApiError(writeError, "Couldn't save the posters. Please try again."));
      if (saved.size > 0) setReport(posterReport(saved.size, none, failed));
    } else if (none + failed === 0) {
      // Nothing is left to repair, so the section goes away: say it in a toast.
      showSuccess(posterReport(saved.size, 0, 0));
    } else {
      setReport(posterReport(saved.size, none, failed));
    }
    if (!refreshed) showError(REFRESH_ERROR);
  };

  const pinZones = async () => {
    const guard = sessionGuard();
    setRunning("zones");
    try {
      const { data } = await pinWatchedZone();
      guard.check();
      const refreshed = await watched.reload().then(() => true, () => false);
      guard.check();
      showSuccess(`Set the time zone on ${plural(data.updated, "watch", "watches")}.`);
      if (!refreshed) showError(REFRESH_ERROR);
    } catch (err) {
      if (err instanceof SessionEndedError || !guard.isCurrent()) return;
      showError(getApiError(err, "Couldn't set the time zone. Please try again."));
    } finally {
      if (guard.isCurrent()) setRunning(null);
    }
  };

  // A running repair stays on screen while the reload empties its count.
  const showPosters = posterless.length > 0 || running === "posters";
  const showZones = zoneless > 0 || running === "zones";
  if (!showPosters && !showZones) return null;

  return (
    <section aria-label="Repair library" style={{ marginTop: 20 }}>
      {header}
      <Space direction="vertical" size={16} style={{ width: "100%" }}>
        {showPosters && (
          <div>
            <Typography.Paragraph type="secondary" style={{ marginBottom: 8 }}>
              {plural(posterless.length, "title has", "titles have")} no poster.
            </Typography.Paragraph>
            <ImportProgress progress={progress} />
            <Button
              block
              icon={<PictureOutlined />}
              loading={running === "posters"}
              disabled={disabled || running === "zones"}
              onClick={() => void repairPosters()}
            >
              Look up missing posters
            </Button>
            <div role="status">
              {report && (
                <Typography.Paragraph type="secondary" style={{ margin: "8px 0 0" }}>{report}</Typography.Paragraph>
              )}
            </div>
          </div>
        )}
        {showZones && (
          <div>
            <Typography.Paragraph type="secondary" style={{ marginBottom: 8 }}>
              {plural(zoneless, "watch has", "watches have")} no time zone, so the day shown can change when you travel.
              {!zone && " This device doesn't report its time zone, so it can't be set from here."}
            </Typography.Paragraph>
            <Popconfirm
              title={`Set the time zone to ${zone}?`}
              description="Watches without one stay on the days you see now, on every device. This can't be undone."
              okText="Set time zone"
              cancelText="Cancel"
              styles={{ root: { maxWidth: "min(360px, calc(100vw - 32px))" } }}
              onConfirm={() => void pinZones()}
              disabled={!zone || disabled || running !== null}
            >
              {/* A long zone name wraps instead of widening the dialog. */}
              <Button
                block
                icon={<ClockCircleOutlined />}
                loading={running === "zones"}
                disabled={!zone || disabled || running === "posters"}
                style={{ height: "auto", whiteSpace: "normal" }}
              >
                {zone ? `Set time zone to ${zone}` : "Set time zone"}
              </Button>
            </Popconfirm>
          </div>
        )}
      </Space>
    </section>
  );
}
