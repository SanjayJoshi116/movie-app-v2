import { useState } from "react";
import { Button, Input, Modal, Tooltip, Typography } from "antd";
import { MessageFilled, MessageOutlined } from "@ant-design/icons";
import { SessionEndedError } from "../api/userApi";
import { NOTE_MAX_LENGTH } from "../constants/limits";
import { FONT_SIZE } from "../constants/typography";
import { useActionIconColor } from "../hooks/useActionIconColor";
import { useToast } from "../hooks/useToast";
import { getApiError } from "../utils/apiError";
import { EntryGoneError, entryGoneMessage } from "../utils/entryGone";

interface Props {
  open: boolean;
  /** The title the note belongs to, as shown (`mediaLabel`). */
  label: string;
  /** The saved note; "" for none. */
  note: string;
  /** Saves the trimmed note ("" removes it); rejects to keep the dialog open. */
  onSave: (note: string) => Promise<void>;
  onClose: () => void;
}

/**
 * Adds, changes or removes a watchlist entry's or list item's note
 * (item-notes). Holds while saving; a failed save keeps what was typed.
 */
export function NoteDialog({ open, label, note, onSave, onClose }: Props) {
  const { showError, showSuccess } = useToast();
  const [text, setText] = useState(note);
  const [saving, setSaving] = useState(false);
  // Each opening starts from the saved note: reset during render, not in an effect.
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  const opening = open ? `${label}\n${note}` : null;
  if (opening !== openedFor) {
    setOpenedFor(opening);
    if (open) setText(note);
  }

  const save = async () => {
    if (saving) return;
    const next = text.trim();
    if (next === note) { onClose(); return; }
    setSaving(true);
    try {
      await onSave(next);
      showSuccess(next ? `Note saved for ${label}` : `Note removed from ${label}`);
      setSaving(false);
      onClose();
    } catch (err) {
      setSaving(false);
      if (err instanceof SessionEndedError) return;
      showError(err instanceof EntryGoneError ? entryGoneMessage(err, label) : getApiError(err, "Couldn't save the note."));
    }
  };

  return (
    <Modal
      title={`Note for ${label}`}
      open={open}
      onOk={save}
      okText={text.trim() || !note ? "Save note" : "Remove note"}
      confirmLoading={saving}
      onCancel={saving ? undefined : onClose}
      cancelButtonProps={{ disabled: saving }}
      closable={!saving}
      maskClosable={!saving}
      keyboard={!saving}
    >
      <Typography.Paragraph type="secondary" style={{ fontSize: FONT_SIZE.body }}>
        A line for yourself: who recommended it, which cut, who to watch it with.
      </Typography.Paragraph>
      <Input.TextArea
        id="item-note"
        name="item-note"
        aria-label={`Note for ${label}`}
        autoComplete="off"
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={NOTE_MAX_LENGTH}
        showCount
        autoSize={{ minRows: 2, maxRows: 4 }}
        disabled={saving}
      />
    </Modal>
  );
}

/** A card's "Add note" / "Edit note" icon button, naming its title (item-notes). */
export function NoteButton({ note, label, onClick }: { note: string | undefined; label: string; onClick: () => void }) {
  const idleIconColor = useActionIconColor();
  const action = note ? "Edit note" : "Add note";
  return (
    <Tooltip title={action}>
      <Button
        type="text"
        size="small"
        icon={note ? <MessageFilled /> : <MessageOutlined />}
        style={note ? undefined : { color: idleIconColor }}
        onClick={(e) => { e.stopPropagation(); onClick(); }}
        aria-label={`${action}: ${label}`}
      />
    </Tooltip>
  );
}
