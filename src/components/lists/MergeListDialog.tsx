import { useState } from "react";
import { Checkbox, Modal, Select, Typography } from "antd";
import { useListsContext } from "../../context/useListsContext";
import { useToast } from "../../hooks/useToast";
import { sessionGuard, SessionEndedError } from "../../api/userApi";
import { getApiError, IMPORT_REFRESH_ERROR } from "../../utils/apiError";
import { allTitlesIn, listToolSummary, saveTitlesAsList } from "../../utils/listTools";
import { FONT_SIZE } from "../../constants/typography";
import type { UserList } from "../../types";

interface Props {
  open: boolean;
  onClose: () => void;
  source: UserList;
  /** Called just before the source list is deleted: the page holds its view
   *  (rather than showing "not found") until `onSourceDeleted` moves it on. */
  onSourceDeleting?: () => void;
  /** Called after the source list was deleted (the page leaves it). */
  onSourceDeleted: () => void;
}

/**
 * "Merge into…" (list-tools): adds the source list's titles to another list.
 * Titles already there are skipped by the bulk endpoint. The source is deleted
 * afterwards only when asked and only when every title is in the target.
 */
export function MergeListDialog({ open, onClose, source, onSourceDeleting, onSourceDeleted }: Props) {
  const { lists, reloadLists, deleteList } = useListsContext();
  const { showSuccess, showError, showInfo } = useToast();
  const [targetId, setTargetId] = useState<number | null>(null);
  const [deleteSource, setDeleteSource] = useState(false);
  const [running, setRunning] = useState(false);
  const targets = lists.filter((l) => l.id !== source.id);

  const reset = () => { setTargetId(null); setDeleteSource(false); };

  const handleMerge = async () => {
    const target = targets.find((l) => l.id === targetId);
    if (running || !target || source.items.length === 0) return;
    const guard = sessionGuard();
    setRunning(true);
    let deleted = false;
    try {
      const sent = source.items.length;
      const { result } = await saveTitlesAsList({
        target: { id: target.id, name: target.name },
        titles: source.items,
        keepNotes: true,
        guard,
      });
      const summary = listToolSummary(target.name, result);
      if (deleteSource && allTitlesIn(result, sent)) {
        onSourceDeleting?.();
        await deleteList(source.id);
        guard.check();
        deleted = true;
      }
      const refreshed = await reloadLists().then(() => true, () => false);
      guard.check();
      (summary.kind === "success" ? showSuccess : showError)(summary.text);
      if (deleteSource && !deleted) showInfo(`"${source.name}" was kept: not every title is in "${target.name}".`);
      if (!refreshed && result.added > 0) showError(IMPORT_REFRESH_ERROR);
    } catch (err) {
      if (err instanceof SessionEndedError) return;
      showError(getApiError(err, "Couldn't merge the list. Please try again."));
      return;
    } finally {
      if (guard.isCurrent()) setRunning(false);
    }
    reset();
    onClose();
    if (deleted) onSourceDeleted();
  };

  return (
    <Modal
      title={`Merge "${source.name}" into…`}
      open={open}
      onOk={handleMerge}
      okText="Merge"
      okButtonProps={{ disabled: targetId === null || source.items.length === 0 }}
      confirmLoading={running}
      onCancel={running ? undefined : () => { reset(); onClose(); }}
      cancelButtonProps={{ disabled: running }}
      closable={!running}
      maskClosable={!running}
      keyboard={!running}
      destroyOnHidden
    >
      <Typography.Text type="secondary" style={{ display: "block", marginBottom: 12, fontSize: FONT_SIZE.body }}>
        Adds this list&apos;s {source.items.length} titles to the list you pick. Titles already there are skipped.
      </Typography.Text>
      <label htmlFor="merge-target" style={{ display: "block", marginBottom: 6 }}>Target list</label>
      <Select
        id="merge-target"
        style={{ width: "100%", marginBottom: 16 }}
        placeholder={targets.length === 0 ? "No other lists" : "Select a list"}
        value={targetId}
        onChange={setTargetId}
        disabled={running || targets.length === 0}
        options={targets.map((l) => ({ label: `${l.name} (${l.items.length} items)`, value: l.id }))}
      />
      <Checkbox checked={deleteSource} disabled={running} onChange={(e) => setDeleteSource(e.target.checked)}>
        Delete &quot;{source.name}&quot; afterwards (only if every title made it in)
      </Checkbox>
    </Modal>
  );
}
