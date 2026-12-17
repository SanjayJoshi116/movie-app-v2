import React, { useState, useRef, useEffect } from "react";
import { Modal, Button, Table, Typography, Alert, Radio, Space, Select } from "antd";
import { DownloadOutlined } from "@ant-design/icons";
import { lookupImportPosters } from "../../utils/importPosters";
import { importResultToast } from "../../utils/importSummary";
import { ImportProgress } from "../ImportProgress";
import { useToast } from "../../hooks/useToast";
import { useListsContext } from "../../context/useListsContext";
import { byPosition, parseCSVForImport } from "../../utils/csvParse";
import type { ParsedEntry } from "../../utils/csvParse";
import { sessionGuard, SessionEndedError, type BulkImportEntry } from "../../api/userApi";
import { addTitlesInOrder } from "../../utils/listTools";
import { getApiError, IMPORT_REFRESH_ERROR } from "../../utils/apiError";
import { FONT_SIZE } from "../../constants/typography";
import { useLatestOnly } from "../../hooks/useLatestOnly";
import { downloadCSV, templateRows } from "../../utils/export";

const { Text } = Typography;

interface Props {
  open: boolean;
  onClose: () => void;
  lockedListId?: number;
}

/** A list import reads only `id` and `title`, so its template has just those. */
function downloadTemplate(type: "movie" | "tv") {
  downloadCSV(
    templateRows(type).map(({ id, title }) => ({ id, title })),
    type === "movie" ? "list_movies_template.csv" : "list_tv_template.csv",
  );
}

const CSVListImportModal = ({ open, onClose, lockedListId }: Props) => {
  const { showSuccess, showError, showInfo } = useToast();
  const { lists, reloadLists, setRanked } = useListsContext();
  const [selectedListId, setSelectedListId] = useState<number | null>(lockedListId ?? null);

  useEffect(() => {
    if (lockedListId != null) setSelectedListId(lockedListId);
  }, [lockedListId, open]);
  const [mediaType, setMediaType] = useState<"movie" | "tv">("movie");
  const [parsed, setParsed] = useState<ParsedEntry[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Only the latest pick's parse is applied.
  const picks = useLatestOnly();

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset so picking the same file again (e.g. after an error) fires `change` again.
    e.target.value = "";
    if (!file) return;
    const isLatest = picks.start();
    setFileName(file.name);
    setParsed([]);
    setParseError(null);
    const reader = new FileReader();
    reader.onerror = () => {
      if (isLatest()) setParseError("Couldn't read that file.");
    };
    reader.onload = (ev) => {
      if (!isLatest()) return; // a later pick (or a close) replaced it
      const { rows, error } = parseCSVForImport(ev.target?.result as string);
      if (error) setParseError(error);
      else setParsed(rows);
    };
    reader.readAsText(file);
  };

  const handleSubmit = async () => {
    if (parsed.length === 0 || selectedListId === null) return;
    // Checked before every write: after a sign-out, and a sign-in as someone
    // else in this tab, the rest of the import must not land in that account.
    const guard = sessionGuard();
    const target = lists.find((l) => l.id === selectedListId);
    // ranked-lists: a ranked list's export carries every title's rank.
    const rows = byPosition(parsed);
    const fileRanked = rows.every((row) => row.position !== undefined);
    setLoading(true);
    try {
      // Posters and scores the file doesn't give, paced to the TMDB proxy's
      // rate limit; the file's own values are kept.
      const { found, missing } = await lookupImportPosters(
        rows.map((row) => ({ ...row, type: row.type ?? mediaType })),
        (done, total) => setProgress({ done, total }),
        () => !guard.isCurrent(),
      );
      guard.check(); // signed out during the lookups: no state change, no write
      setProgress(null);

      // A ranked file into an empty list makes it ranked; titles already in a
      // list are never reordered, so any other list keeps its own setting.
      let ranked = target?.ranked === true;
      if (!ranked && fileRanked && target?.items.length === 0) {
        await setRanked(selectedListId, true);
        guard.check();
        ranked = true;
      }

      const entries: BulkImportEntry[] = rows.map((row, i) => ({
        mediaId: row.mediaId,
        mediaType: row.type ?? mediaType,
        title: row.title,
        posterPath: found[i]!.posterPath,
        voteAverage: found[i]!.voteAverage ?? 0,
        ...(row.note ? { note: row.note } : {}),
      }));
      // One request per 500 rows (not one per row), shown in file order.
      const result = await addTitlesInOrder(selectedListId, entries, { ranked, guard });
      guard.check();

      // The items are saved even if this fails; only what's on screen is stale.
      const refreshed = await reloadLists().then(() => true, () => false);
      const toast = importResultToast(result, { already: "already in list", collection: "list", missing });
      ({ error: showError, info: showInfo, success: showSuccess })[toast.kind](toast.text);
      if (toast.kind !== "error") handleClose(); // an error keeps the dialog open
      if (!refreshed && result.added > 0) showError(IMPORT_REFRESH_ERROR);
    } catch (err) {
      // Signed out mid-import: drop it. Nothing more is written, and nothing
      // is shown or reloaded for whoever signs in next.
      if (err instanceof SessionEndedError) return;
      showError(getApiError(err, "Import failed. Please try again."));
    } finally {
      if (guard.isCurrent()) {
        setProgress(null);
        setLoading(false);
      }
    }
  };

  const handleClose = () => {
    picks.cancel();
    setParsed([]);
    setParseError(null);
    setFileName(null);
    setSelectedListId(lockedListId ?? null);
    setMediaType("movie");
    if (fileInputRef.current) fileInputRef.current.value = "";
    onClose();
  };

  const preview = parsed.slice(0, 10);

  return (
    <Modal
      title="Import CSV to List"
      open={open}
      // A running import can't be closed, so it can't be started twice at once.
      onCancel={loading ? undefined : handleClose}
      maskClosable={!loading}
      keyboard={!loading}
      closable={!loading}
      footer={null}
      destroyOnHidden
    >
      <div style={{ marginBottom: 12 }}>
        <Text type="secondary" style={{ fontSize: FONT_SIZE.body }}>
          Upload a CSV with columns <code>id</code> (TMDB ID) and <code>title</code>. An optional <code>type</code> column
          (<code>movie</code>/<code>tv</code>) sets each row&apos;s type; the default type applies to rows without one.
          A <code>position</code> on every row (a ranked list&apos;s export) makes an empty list ranked, in that order.
        </Text>
      </div>

      <div style={{ marginBottom: 12 }}>
        <label htmlFor="csv-import-target" style={{ display: "block", marginBottom: 6 }}>Target list:</label>
        <Select
          id="csv-import-target"
          style={{ width: "100%" }}
          placeholder="Select a list"
          value={selectedListId}
          onChange={setSelectedListId}
          disabled={lockedListId != null}
          options={lists.map((l) => ({ label: `${l.name} (${l.items.length} items)`, value: l.id }))}
        />
      </div>

      <div style={{ marginBottom: 12, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
        <div>
          <Text style={{ marginRight: 12 }}>Default type:</Text>
          <Radio.Group value={mediaType} onChange={(e) => setMediaType(e.target.value)}>
            <Radio.Button value="movie">Movies</Radio.Button>
            <Radio.Button value="tv">TV Shows</Radio.Button>
          </Radio.Group>
        </div>
        <Space size={8}>
          <Button size="small" icon={<DownloadOutlined />} onClick={() => downloadTemplate("movie")}>
            Movie Template
          </Button>
          <Button size="small" icon={<DownloadOutlined />} onClick={() => downloadTemplate("tv")}>
            TV Template
          </Button>
        </Space>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".csv"
        aria-label="CSV file to import"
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

      {parsed.length > 0 && (
        <>
          <Text style={{ display: "block", marginBottom: 8 }}>
            {parsed.length} entr{parsed.length !== 1 ? "ies" : "y"} found
            {parsed.length > 10 ? ` — showing first 10` : ""}:
          </Text>
          <Table
            size="small"
            pagination={false}
            dataSource={preview.map((r, i) => ({ ...r, type: r.type ?? mediaType, key: `${i}-${r.mediaId}` }))}
            columns={[
              { title: "TMDB ID", dataIndex: "mediaId", width: 100 },
              { title: "Type", dataIndex: "type", width: 70 },
              { title: "Title", dataIndex: "title", ellipsis: true },
            ]}
            style={{ marginBottom: 16 }}
          />
          <ImportProgress progress={progress} />
          <Button
            type="primary"
            block
            loading={loading}
            disabled={selectedListId === null}
            onClick={handleSubmit}
          >
            Import {parsed.length} item{parsed.length !== 1 ? "s" : ""}
          </Button>
        </>
      )}
    </Modal>
  );
};

export default CSVListImportModal;
