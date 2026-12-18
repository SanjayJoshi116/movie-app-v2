import React, { useContext, useEffect, useState, useRef } from "react";
import { Modal, Button, Typography, Alert, Tag, Space, Spin } from "antd";
import JSZip from "jszip";
import { useToast } from "../../hooks/useToast";
import { getApiError, IMPORT_REFRESH_ERROR } from "../../utils/apiError";
import { useAppContext } from "../../context/useAppContext";
import { useListsContext } from "../../context/useListsContext";
import userApi, {
  addBulkResult, bulkImport, bulkImportDismissed, bulkImportEpisodeProgress, bulkImportFollowed,
  bulkImportFollowedCompanies, bulkImportHiddenSuggestions, bulkImportMuted, bulkImportRewatches, bulkImportServices,
  currentSessionGeneration, emptyBulkResult, isCurrentSession,
  sessionGuard, SessionEndedError,
  type BulkImportResult, type SessionGuard,
} from "../../api/userApi";
import { FollowedPeopleContext } from "../../context/FollowedPeopleContext";
import { FollowedCompaniesContext } from "../../context/FollowedCompaniesContext";
import { MyServicesContext } from "../../context/MyServicesContext";
import { RewatchesContext } from "../../context/RewatchesContext";
import { AbandonedContext } from "../../context/AbandonedContext";
import { MutedTitlesContext } from "../../context/MutedTitlesContext";
import { notifyDismissedChanged } from "../../hooks/useDismissedRecommendations";
import { notifyEpisodeProgressChanged } from "../../hooks/useEpisodeProgress";
import { notifyHiddenPeopleChanged } from "../../hooks/useHiddenSuggestions";
import { lookupImportPosters } from "../../utils/importPosters";
import { notAddedParts, type LimitedCollection } from "../../utils/importSummary";
import { ImportProgress } from "../ImportProgress";
import {
  readBackupZip,
  checkBackupFileSize,
  checkBackupZipSize,
  BackupTooLargeError,
  BACKUP_VERSION,
  type BackupContents,
} from "../../utils/backup";
import type { BackupRow } from "../../utils/csvParse";
import { orderForImport } from "../../utils/listImport";
import { addTitlesInOrder } from "../../utils/listTools";
import { plural } from "../../utils/plural";
import { fetchAllPages } from "../../utils/fetchAllPages";
import type { UserListDTO } from "../../types";
import { FONT_SIZE } from "../../constants/typography";
import { useLatestOnly } from "../../hooks/useLatestOnly";
import {
  diffBackup, pairBackupLists, pickAll, pickedContents, pickedCount, readAccountSnapshot, restorableRatings,
  restoredLists,
  type BackupDiff, type BackupPicks, type SectionKey,
} from "../../utils/backupDiff";
import { BackupDiffPanel } from "./BackupDiffPanel";

const { Text } = Typography;

/** Per-section outcome; `error` set means the whole section failed. */
interface SectionResult extends BulkImportResult {
  label: string;
  error?: boolean;
  note?: string;
  /** The section's library limit, if it has one. */
  collection?: LimitedCollection;
  /** Lists that couldn't be created: a failure even when the list was empty. */
  failedLists?: number;
  /** The server's reason for the first of them (the list limit, say). */
  failedListsReason?: string;
}

const sectionFailed = (s: SectionResult) => !!s.error || s.failed > 0 || s.overLimit > 0 || (s.failedLists ?? 0) > 0;

/** Fill in posters the backup doesn't have (v1 or hand-made files), paced to
 *  the TMDB proxy's rate limit. Returns how many titles are still missing one. */
async function enrichPosterPaths(
  rows: BackupRow[],
  onProgress: (done: number, total: number) => void,
  guard: SessionGuard,
): Promise<number> {
  // parseBackupCSV reads a blank or bad score as 0, and a row with a poster
  // is never looked up for its score (item 44). A row looked up for its
  // poster anyway keeps TMDB's score when the backup's is 0 (item 45): the
  // call is already paid for.
  const { found, missing } = await lookupImportPosters(
    rows.map((r) => ({ ...r, voteAverage: !r.posterPath && r.voteAverage === 0 ? undefined : r.voteAverage })),
    onProgress,
    () => !guard.isCurrent(),
  );
  rows.forEach((r, i) => {
    r.posterPath = found[i]!.posterPath;
    r.voteAverage = found[i]!.voteAverage ?? 0;
  });
  return missing;
}

const mediaFields = (r: BackupRow) => ({
  mediaId: r.mediaId,
  mediaType: r.type,
  title: r.title,
  posterPath: r.posterPath,
  voteAverage: r.voteAverage,
});

function describeResult(r: SectionResult): string {
  if (r.error) return `${r.label}: failed`;
  const parts = [`${r.added} added`, `${r.skipped} skipped`, ...notAddedParts(r, r.collection)];
  if (r.failedLists) {
    const reason = r.failedListsReason ? ` (${r.failedListsReason})` : "";
    parts.push(`${r.failedLists} list${r.failedLists === 1 ? "" : "s"} couldn't be created${reason}`);
  }
  return `${r.label}: ${parts.join(", ")}${r.note ? ` (${r.note})` : ""}`;
}

interface Props {
  open: boolean;
  onClose: () => void;
  /** Told when a restore starts and ends, so the dialog that opened this one holds too. */
  onBusyChange?: (busy: boolean) => void;
}

const CSVImportAllModal = ({ open, onClose, onBusyChange }: Props) => {
  const { showSuccess, showError } = useToast();
  const { reloadWatchlist, reloadWatched, reloadRatings } = useAppContext();
  const { createList, reloadLists } = useListsContext();
  // Straight from the context: useFollowedPeople() would start the provider's
  // lazy fetch, so merely opening this dialog fetched /followed-people/.
  const reloadFollowed = useContext(FollowedPeopleContext)?.reload;
  const reloadMuted = useContext(MutedTitlesContext)?.reload;
  const reloadFollowedStudios = useContext(FollowedCompaniesContext)?.reload;
  const reloadServices = useContext(MyServicesContext)?.retry;
  const reloadRewatches = useContext(RewatchesContext)?.quietReload;
  // Read directly: the dialog's tests render without the shelf's provider.
  const reloadAbandoned = useContext(AbandonedContext)?.reload;
  const [contents, setContents] = useState<BackupContents | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SectionResult[] | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [postersMissing, setPostersMissing] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Only the latest pick's parse is applied.
  const picks = useLatestOnly();
  // backup-diff: the backup compared with the account as it is now. Without
  // one (loading or failed), Import restores the whole backup, as before.
  const [comparison, setComparison] = useState<
    { status: "loading" } | { status: "error" } | { status: "ready"; diff: BackupDiff; picks: BackupPicks } | null
  >(null);
  // Only the latest comparison (a new pick or a Retry replaces it) applies.
  const comparisons = useLatestOnly();

  const compare = async (read: BackupContents) => {
    const isLatest = comparisons.start();
    const generation = currentSessionGeneration();
    setComparison({ status: "loading" });
    try {
      const snapshot = await readAccountSnapshot();
      if (!isLatest() || !isCurrentSession(generation)) return;
      const diff = diffBackup(read, snapshot);
      setComparison({ status: "ready", diff, picks: pickAll(diff) });
    } catch {
      if (isLatest() && isCurrentSession(generation)) setComparison({ status: "error" });
    }
  };

  const setSectionPicks = (key: SectionKey, next: Set<string>) =>
    setComparison((prev) => (prev?.status === "ready" ? { ...prev, picks: { ...prev.picks, [key]: next } } : prev));

  // Reported to whatever opened this dialog (Edit Profile), so a held restore
  // holds it too: Escape in a held dialog isn't stopped and would close it.
  useEffect(() => {
    onBusyChange?.(loading);
    return () => onBusyChange?.(false);
  }, [loading, onBusyChange]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    // Reset so picking the same file again fires `change` again.
    input.value = "";
    if (!file) return;
    const isLatest = picks.start();
    setFileName(file.name);
    comparisons.cancel();
    setComparison(null);
    setContents(null);
    setParseError(null);
    setResults(null);
    setPostersMissing(0);
    try {
      // Size checks come before anything is decompressed (loadAsync only reads the directory).
      checkBackupFileSize(file.size);
      const zip = await JSZip.loadAsync(file);
      checkBackupZipSize(zip);
      const read = await readBackupZip(zip);
      // A later pick (or a close) replaced this one while it was reading.
      if (isLatest()) {
        setContents(read);
        void compare(read);
      }
    } catch (err) {
      if (!isLatest()) return;
      setParseError(
        err instanceof BackupTooLargeError || (err instanceof Error && err.message.startsWith("No recognizable"))
          ? err.message
          : "Could not read ZIP file. Make sure it's a valid CINE DB backup.",
      );
    }
  };

  /** A picked restore passes `picked`: the indexes of the lists to restore and
   *  the comparison's pairing, so titles land in the lists the panel showed. */
  const importLists = async (
    lists: BackupContents["lists"], guard: SessionGuard,
    picked?: { only: Set<number>; pairing: (number | undefined)[] },
  ): Promise<SectionResult> => {
    const result: SectionResult = { ...emptyBulkResult(), label: "Lists" };
    guard.check();
    // A fresh read, not the context: it may be stale, and this has to be exact
    // for re-running an import to never create a second list with the same name.
    const existing = await fetchAllPages<UserListDTO>(userApi, "/lists/");
    // Only lists that existed before this import, each matched at most once,
    // by the one rule the comparison uses too (pairBackupLists). A picked
    // restore keeps the comparison's pairing; a paired list deleted since is
    // created again.
    const stillThere = new Set(existing.map((l) => l.id));
    const paired = picked
      ? picked.pairing.map((id) => (id !== undefined && stillThere.has(id) ? id : undefined))
      : pairBackupLists(lists, existing);
    const rankedIds = new Set(existing.filter((l) => l.ranked).map((l) => l.id));
    let created = 0;
    // Lists without a createdAt (older backups) are created in reverse, so they
    // keep the backup's order.
    const indexed = lists.map((list, index) => ({ list, index }));
    for (const { list, index } of orderForImport(indexed, (e) => e.list.createdAt)) {
      if (picked && !picked.only.has(index)) continue;
      let listId = paired[index];
      if (listId === undefined) {
        guard.check(); // outside the try: an ended session isn't one failed list
        try {
          // Created ranked (ranked-lists), so the titles sent next keep their order.
          const made = await createList(list.name, list.description, list);
          if (!made) throw new Error("not created");
          listId = made.id;
          if (list.ranked) rankedIds.add(listId);
          created += 1;
        } catch (err) {
          result.failed += list.entries.length;
          result.failedLists = (result.failedLists ?? 0) + 1;
          result.failedListsReason ??= getApiError(err, "") || undefined;
          continue;
        }
      }
      // 500 per request, each item's added date kept, so the restored list
      // keeps its order (one POST per item scrambled it and ate the throttle).
      const entries = list.entries.map((e) => ({
        ...mediaFields(e), ...(e.addedAt ? { addedAt: e.addedAt } : {}), ...(e.note ? { note: e.note } : {}),
      }));
      const r = await addTitlesInOrder(listId, entries, { ranked: rankedIds.has(listId), guard });
      addBulkResult(result, r);
    }
    result.note = `${created} new list${created === 1 ? "" : "s"}`;
    return result;
  };

  const handleSubmit = async () => {
    if (!contents) return;
    // Only the picked rows when a comparison is shown; else the whole backup.
    const shown = comparison?.status === "ready" ? comparison : null;
    const source = shown ? pickedContents(contents, shown.picks) : contents;
    const listsToRestore = shown
      ? { only: restoredLists(source, shown.picks), pairing: shown.diff.listPairing }
      : undefined;
    // Every write checks this: after a sign-out (and a sign-in as someone else
    // in this tab), the rest of the restore must not land in that account.
    const guard = sessionGuard();
    setLoading(true);
    const sections: SectionResult[] = [];
    // Each section runs on its own: one failing never stops the others. An
    // ended session isn't a failed section; it ends the whole restore.
    const run = async (
      label: string,
      fn: () => Promise<BulkImportResult | SectionResult>,
      { note, collection }: { note?: string; collection?: LimitedCollection } = {},
    ) => {
      try {
        const r = await fn();
        sections.push({ note, ...r, label, collection });
      } catch (err) {
        if (err instanceof SessionEndedError) throw err;
        sections.push({ ...emptyBulkResult(), label, error: true });
      }
    };

    try {
      const postersMissing = await enrichPosterPaths(
        [...source.watchlist, ...source.watched, ...source.didntFinish, ...source.lists.flatMap((l) => l.entries)],
        (done, total) => setProgress({ done, total }),
        guard,
      );
      guard.check();
      setProgress(null);
      setPostersMissing(postersMissing);

      if (source.watchlist.length > 0) {
        await run(
          "Watchlist",
          () => bulkImport(
            "watchlist",
            source.watchlist.map((r) => ({ ...mediaFields(r), addedAt: r.addedAt, pinnedAt: r.pinnedAt, note: r.note })),
            { guard },
          ),
          { collection: "watchlist" },
        );
      }
      if (source.watched.length > 0) {
        await run("Watched", () =>
          bulkImport(
            "watched",
            source.watched.map((r) => ({
              ...mediaFields(r),
              watchedAt: r.watchedAt,
              watchedTz: r.watchedTz,
              runtimeMinutes: r.runtimeMinutes,
              platform: r.platform,
            })),
            { guard },
          ),
          { collection: "watched" },
        );
      }
      // After the watched history: the server leaves out a rewatch of a title that isn't watched.
      if (source.rewatches.length > 0) {
        await run("Rewatches", () => bulkImportRewatches(source.rewatches, { guard }), { collection: "rewatches" });
      }
      // did-not-finish: after the watched history, so a title in both ends
      // watched only (the server skips watched titles for the shelf).
      if (source.didntFinish.length > 0) {
        await run(
          "Didn't finish",
          () => bulkImport(
            "abandoned",
            source.didntFinish.map((r) => ({ ...mediaFields(r), abandonedAt: r.abandonedAt })),
            { guard },
          ),
          { collection: "abandoned" },
        );
      }
      const ratings = restorableRatings(source.ratings);
      if (ratings.length > 0) {
        await run(
          "Ratings",
          () =>
            bulkImport(
              "ratings",
              ratings.map((r) => ({
                mediaId: r.mediaId,
                mediaType: r.type,
                title: r.title,
                userRating: r.userRating,
                review: r.review ?? "",
                ratedAt: r.ratedAt,
              })),
              { guard },
            ),
          { note: "restored locally, not sent to TMDB", collection: "ratings" },
        );
      }
      if (listsToRestore ? listsToRestore.only.size > 0 : source.lists.length > 0) {
        await run("Lists", () => importLists(source.lists, guard, listsToRestore), { collection: "list" });
      }
      if (source.followed.length > 0) {
        await run("Following", () =>
          bulkImportFollowed(
            source.followed.map((p) => ({
              personId: p.personId, name: p.name, profilePath: p.profilePath,
              ...(p.followedAt ? { followedAt: p.followedAt } : {}),
              scope: p.scope ?? "all",
            })),
            { guard },
          ),
          { collection: "followed" },
        );
      }
      // follow-studios: after followed.csv, like the person follows.
      if (source.followedStudios.length > 0) {
        await run("Followed studios", () =>
          bulkImportFollowedCompanies(
            source.followedStudios.map((c) => ({
              companyId: c.companyId, name: c.name, logoPath: c.logoPath,
              ...(c.followedAt ? { followedAt: c.followedAt } : {}),
            })),
            { guard },
          ),
          { collection: "followed_companies" },
        );
      }
      if (source.services.length > 0) {
        await run("My services", () => bulkImportServices(source.services, { guard }), {
          collection: "streaming_services",
        });
      }
      if (source.episodeProgress.length > 0) {
        await run("Episode progress", () => bulkImportEpisodeProgress(source.episodeProgress, { guard }), {
          collection: "episode_progress",
        });
      }
      // After followed.csv: mutes only matter for follows' news.
      if (source.muted.length > 0) {
        await run("Hidden from notifications", () => bulkImportMuted(source.muted, { guard }), {
          collection: "muted",
        });
      }
      if (source.dismissed.length > 0) {
        await run("Hidden from For You", () => bulkImportDismissed(source.dismissed, { guard }), {
          collection: "dismissed",
        });
      }
      if (source.hiddenPeople.length > 0) {
        await run("Hidden from suggestions", () => bulkImportHiddenSuggestions(source.hiddenPeople, { guard }), {
          collection: "hidden_people",
        });
      }

      guard.check();
      const reloads = await Promise.allSettled([
        reloadWatchlist(), reloadWatched(), reloadRatings(), reloadLists(),
        ...(reloadAbandoned ? [reloadAbandoned()] : []),
      ]);
      // Refetches only if something on screen already uses follows; either
      // way it counts as a follow change, so the notifications refresh.
      if (source.followed.length > 0) reloadFollowed?.();
      if (source.muted.length > 0) reloadMuted?.();
      if (source.followedStudios.length > 0) reloadFollowedStudios?.();
      if (source.services.length > 0) reloadServices?.();
      if (source.rewatches.length > 0) void reloadRewatches?.();
      if (source.dismissed.length > 0) notifyDismissedChanged("restored");
      if (source.hiddenPeople.length > 0) notifyHiddenPeopleChanged();
      // An open TV page would otherwise still offer to start tracking, and
      // saving that would overwrite the restored position. The bell listens too.
      if (source.episodeProgress.length > 0) notifyEpisodeProgressChanged();

      setResults(sections);
      const anyFailed = sections.some(sectionFailed);
      if (anyFailed) showError("Import finished with some failures. See the details.");
      else showSuccess("Import complete.");
      // The entries are saved; only what's on screen is stale.
      const anyAdded = sections.some((s) => s.added > 0);
      if (anyAdded && reloads.some((r) => r.status === "rejected")) showError(IMPORT_REFRESH_ERROR);
    } catch (err) {
      // Signed out mid-restore: drop it silently. What already went out
      // landed in the account that sent it; nothing more is written. Any
      // other failure (outside the per-section runs) is reported, never thrown.
      if (!(err instanceof SessionEndedError)) showError(getApiError(err, "Import failed. Please try again."));
    } finally {
      if (guard.isCurrent()) {
        setProgress(null);
        setLoading(false);
      }
    }
  };

  const handleClose = () => {
    picks.cancel();
    comparisons.cancel();
    setComparison(null);
    setContents(null);
    setParseError(null);
    setFileName(null);
    setResults(null);
    setPostersMissing(0);
    if (fileInputRef.current) fileInputRef.current.value = "";
    onClose();
  };

  const anyFailed = results?.some(sectionFailed);
  const ready = comparison?.status === "ready" ? comparison : null;
  const pickedTotal = ready ? pickedCount(ready.diff, ready.picks) : 0;

  return (
    <Modal
      title="Import All Data from Backup"
      open={open}
      // A running restore can't be closed: closing and re-running it alongside
      // the first created every list twice.
      onCancel={loading ? undefined : handleClose}
      maskClosable={!loading}
      keyboard={!loading}
      closable={!loading}
      footer={null}
      destroyOnHidden
      // Room for the comparison's rows.
      // antd keeps its own side margins on narrow screens.
      width={ready && !results ? 720 : undefined}
    >
      <div style={{ marginBottom: 12 }}>
        <Text type="secondary" style={{ fontSize: FONT_SIZE.body }}>
          Upload a CINE DB backup ZIP file. Existing entries are skipped, never overwritten.
        </Text>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".zip"
        aria-label="Backup ZIP file to import"
        onChange={handleFileChange}
        disabled={loading}
        style={{ marginBottom: fileName ? 8 : 16 }}
      />
      {fileName && (
        <Text type="secondary" style={{ display: "block", fontSize: FONT_SIZE.caption, marginBottom: 12 }}>
          {fileName}
        </Text>
      )}

      {parseError && <Alert type="error" message={parseError} style={{ marginBottom: 16 }} showIcon />}

      {results && (
        <Alert
          type={anyFailed ? "warning" : "success"}
          showIcon
          style={{ marginBottom: 16 }}
          message={anyFailed ? "Import finished with some failures" : "Import complete"}
          description={
            results.length === 0 ? "Nothing to import." : (
              <div>
                {results.map((r) => (
                  <div key={r.label}>{describeResult(r)}</div>
                ))}
                {postersMissing > 0 && (
                  <div>{postersMissing} saved without a poster (TMDB had none, or the lookup kept failing).</div>
                )}
              </div>
            )
          }
        />
      )}

      {contents && !results && (
        <>
          {contents.version > BACKUP_VERSION && (
            <Alert
              type="info"
              showIcon
              style={{ marginBottom: 12 }}
              message="This backup was made by a newer version of CINE DB. Anything this version doesn't recognize is skipped."
            />
          )}
          {comparison?.status === "loading" && (
            <div style={{ marginBottom: 16 }}>
              <Spin size="small" />{" "}
              <Text type="secondary" style={{ fontSize: FONT_SIZE.body }}>Comparing with your library…</Text>
            </div>
          )}
          {comparison?.status === "error" && (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 12 }}
              message="Couldn't compare this backup with your library."
              description="Import restores the whole backup. Titles you already have are skipped."
              action={
                <Button size="small" onClick={() => void compare(contents)} disabled={loading}>
                  Retry
                </Button>
              }
            />
          )}
          {ready ? (
            <BackupDiffPanel
              diff={ready.diff} picks={ready.picks} pickedTotal={pickedTotal} onPicksChange={setSectionPicks}
            />
          ) : (
            <div style={{ marginBottom: 16 }}>
              <Text style={{ display: "block", marginBottom: 8 }}>Contents:</Text>
              <Space wrap>
                <Tag color="blue">{contents.watchlist.length} watchlist items</Tag>
                <Tag color="green">{contents.watched.length} watched items</Tag>
                {contents.rewatches.length > 0 && (
                  <Tag color="green">{plural(contents.rewatches.length, "rewatch", "rewatches")}</Tag>
                )}
                <Tag color="gold">{contents.ratings.length} ratings</Tag>
                {contents.followed.length > 0 && <Tag color="cyan">{contents.followed.length} followed people</Tag>}
                {contents.followedStudios.length > 0 && (
                  <Tag color="cyan">{contents.followedStudios.length} followed {contents.followedStudios.length === 1 ? "studio" : "studios"}</Tag>
                )}
                {contents.services.length > 0 && (
                  <Tag color="cyan">{contents.services.length} streaming {contents.services.length === 1 ? "service" : "services"}</Tag>
                )}
                {contents.episodeProgress.length > 0 && (
                  <Tag color="geekblue">{contents.episodeProgress.length} shows in progress</Tag>
                )}
                {contents.muted.length > 0 && <Tag>{contents.muted.length} hidden from notifications</Tag>}
                {contents.dismissed.length > 0 && <Tag>{contents.dismissed.length} hidden from For You</Tag>}
                {contents.hiddenPeople.length > 0 && <Tag>{contents.hiddenPeople.length} hidden from suggestions</Tag>}
                {contents.lists.map((l, i) => (
                  // Index key: two lists in one backup can share a name.
                  <Tag key={i} color="purple">
                    {l.name} ({l.entries.length})
                  </Tag>
                ))}
              </Space>
            </div>
          )}
          <ImportProgress progress={progress} />
          <Button
            type="primary"
            block
            loading={loading}
            disabled={comparison?.status === "loading" || (ready !== null && pickedTotal === 0)}
            onClick={handleSubmit}
          >
            {ready ? `Restore ${pickedTotal} picked` : "Import All"}
          </Button>
        </>
      )}

      {results && (
        <Button block onClick={handleClose}>
          Done
        </Button>
      )}
    </Modal>
  );
};

export default CSVImportAllModal;
