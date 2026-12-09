import { useState } from "react";
import { Input, Modal, Select, Typography } from "antd";
import { useListsContext } from "../../context/useListsContext";
import { useToast } from "../../hooks/useToast";
import { sessionGuard, SessionEndedError } from "../../api/userApi";
import { getApiError, IMPORT_REFRESH_ERROR } from "../../utils/apiError";
import { listToolSummary, saveTitlesAsList, type ListToolTitle } from "../../utils/listTools";
import { FONT_SIZE } from "../../constants/typography";

const NEW_LIST = -1;

interface Props {
  open: boolean;
  titles: ListToolTitle[];
  onClose: () => void;
  /** After a run that wrote (the page leaves select mode). */
  onDone: () => void;
  /** The list page this was opened from: not offered as a target. */
  excludeListId?: number;
}

/**
 * Adds a selection to an existing list or a new one (library-bulk-actions),
 * through the list tools' `saveTitlesAsList`: one request per 500, and a
 * report of what was added, already there and over the limit.
 */
export function BulkAddToListDialog({ open, titles, onClose, onDone, excludeListId }: Props) {
  const { lists, createList, reloadLists } = useListsContext();
  const { showSuccess, showError } = useToast();
  const [targetId, setTargetId] = useState<number | null>(null);
  const [newName, setNewName] = useState("");
  const [running, setRunning] = useState(false);
  const targets = lists.filter((l) => l.id !== excludeListId);
  const creating = targetId === NEW_LIST;
  const ready = targetId !== null && (!creating || newName.trim() !== "") && titles.length > 0;

  const run = async () => {
    if (running || !ready) return;
    const existing = targets.find((l) => l.id === targetId);
    if (!creating && !existing) return;
    const guard = sessionGuard();
    setRunning(true);
    try {
      const { list, result } = await saveTitlesAsList({
        target: creating
          ? { create: () => createList(newName.trim(), "") }
          : { id: existing!.id, name: existing!.name },
        titles,
        guard,
      });
      const refreshed = await reloadLists().then(() => true, () => false);
      guard.check();
      const summary = listToolSummary(list.name, result);
      (summary.kind === "success" ? showSuccess : showError)(summary.text);
      if (!refreshed && result.added > 0) showError(IMPORT_REFRESH_ERROR);
    } catch (err) {
      if (err instanceof SessionEndedError) return;
      showError(getApiError(err, "Couldn't add these titles to the list. Please try again."));
      return;
    } finally {
      if (guard.isCurrent()) setRunning(false);
    }
    onDone();
    onClose();
  };

  return (
    <Modal
      title="Add to list"
      open={open}
      onOk={run}
      okText="Add"
      okButtonProps={{ disabled: !ready }}
      confirmLoading={running}
      onCancel={running ? undefined : onClose}
      cancelButtonProps={{ disabled: running }}
      closable={!running}
      maskClosable={!running}
      keyboard={!running}
      destroyOnHidden
    >
      <Typography.Text type="secondary" style={{ display: "block", marginBottom: 12, fontSize: FONT_SIZE.body }}>
        Adds {titles.length === 1 ? "1 title" : `${titles.length} titles`}. Titles already in the list are skipped.
      </Typography.Text>
      <label htmlFor="bulk-add-list" style={{ display: "block", marginBottom: 6 }}>List</label>
      <Select
        id="bulk-add-list"
        style={{ width: "100%", marginBottom: 12 }}
        placeholder="Select a list"
        value={targetId}
        onChange={setTargetId}
        disabled={running}
        options={[
          { label: "New list…", value: NEW_LIST },
          ...targets.map((l) => ({ label: `${l.name} (${l.items.length} items)`, value: l.id })),
        ]}
      />
      {creating && (
        <>
          <label htmlFor="bulk-add-new-list" style={{ display: "block", marginBottom: 6 }}>New list name</label>
          <Input
            id="bulk-add-new-list"
            name="bulk-add-new-list"
            autoComplete="off"
            maxLength={200}
            value={newName}
            disabled={running}
            onChange={(e) => setNewName(e.target.value)}
          />
        </>
      )}
    </Modal>
  );
}
