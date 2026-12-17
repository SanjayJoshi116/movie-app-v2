import { useEffect, useState } from "react";
import { Form, Input, Modal, Typography } from "antd";
import { useListsContext } from "../../context/useListsContext";
import { useToast } from "../../hooks/useToast";
import { sessionGuard, SessionEndedError } from "../../api/userApi";
import { getApiError, IMPORT_REFRESH_ERROR } from "../../utils/apiError";
import { listToolSummary, saveTitlesAsList, type ListToolTitle } from "../../utils/listTools";
import { FONT_SIZE } from "../../constants/typography";

interface Props {
  open: boolean;
  onClose: () => void;
  /** Dialog heading, e.g. "Duplicate list" or "Save as list". */
  heading: string;
  defaultName: string;
  defaultDescription?: string;
  /** The titles to save, in the order the user sees them. */
  titles: ListToolTitle[];
  /** Duplicate: keep each title's added date. */
  keepDates?: boolean;
  /** Duplicate: keep each item's note (item-notes). */
  keepNotes?: boolean;
  /** Duplicate of a ranked list: the copy is ranked too, in the order of `titles` (ranked-lists). */
  ranked?: boolean;
  /** Duplicate: an empty list can be copied too. */
  allowEmpty?: boolean;
  /** Called with the new list once it is saved (Duplicate opens it). */
  onSaved?: (list: { id: number; name: string }) => void;
}

/**
 * Creates a list from `titles` through `saveTitlesAsList` (list-tools): used
 * by Duplicate, Save as list (Watched, Watchlist) and Save collection as list.
 * Holds while it runs, like the import dialogs, and a sign-out mid-run ends it
 * without a write or a message.
 */
export function SaveAsListDialog({
  open, onClose, heading, defaultName, defaultDescription = "", titles, keepDates, keepNotes, ranked, allowEmpty,
  onSaved,
}: Props) {
  const { createList, reloadLists } = useListsContext();
  const { showSuccess, showError } = useToast();
  const [form] = Form.useForm<{ name: string; description?: string }>();
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (open) form.setFieldsValue({ name: defaultName, description: defaultDescription });
  }, [open, defaultName, defaultDescription, form]);

  const handleSave = async () => {
    const empty = titles.length === 0 && !allowEmpty;
    if (running || empty) return;
    let values: { name: string; description?: string };
    try {
      values = await form.validateFields();
    } catch {
      return; // the form shows what's missing
    }
    const guard = sessionGuard();
    setRunning(true);
    let created: { id: number; name: string } | null = null;
    try {
      const { list, result } = await saveTitlesAsList({
        target: {
          create: () => createList(values.name.trim(), (values.description ?? "").trim(), { ranked }),
        },
        titles,
        keepDates,
        keepNotes,
        guard,
      });
      created = list;
      // Counts and order from the server. The list is saved even if this fails.
      const refreshed = await reloadLists().then(() => true, () => false);
      guard.check();
      const summary = listToolSummary(list.name, result);
      (summary.kind === "success" ? showSuccess : showError)(summary.text);
      if (!refreshed && result.added > 0) showError(IMPORT_REFRESH_ERROR);
    } catch (err) {
      if (err instanceof SessionEndedError) return;
      // A failed create (the 200-list limit names itself) made no list.
      showError(getApiError(err, "Couldn't save the list. Please try again."));
      return;
    } finally {
      if (guard.isCurrent()) setRunning(false);
    }
    // A created list is never offered again: a second Save would make a second list.
    form.resetFields();
    onClose();
    if (created) onSaved?.(created);
  };

  return (
    <Modal
      title={heading}
      open={open}
      onOk={handleSave}
      okText="Save list"
      okButtonProps={{ disabled: titles.length === 0 && !allowEmpty }}
      confirmLoading={running}
      // A running save can't be closed, so it can't be started twice at once.
      onCancel={running ? undefined : () => { form.resetFields(); onClose(); }}
      cancelButtonProps={{ disabled: running }}
      closable={!running}
      maskClosable={!running}
      keyboard={!running}
      destroyOnHidden
    >
      <Typography.Text type="secondary" style={{ display: "block", marginBottom: 12, fontSize: FONT_SIZE.body }}>
        {titles.length === 1 ? "1 title" : `${titles.length.toLocaleString("en-US")} titles`} will be saved, in the order shown.
      </Typography.Text>
      <Form form={form} layout="vertical">
        <Form.Item
          name="name"
          label="List Name"
          htmlFor="save-list-name"
          rules={[{ required: true, whitespace: true, message: "Please enter a list name" }]}
        >
          <Input id="save-list-name" autoComplete="off" maxLength={200} />
        </Form.Item>
        <Form.Item name="description" label="Description (optional)" htmlFor="save-list-description">
          <Input.TextArea id="save-list-description" maxLength={200} rows={2} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
