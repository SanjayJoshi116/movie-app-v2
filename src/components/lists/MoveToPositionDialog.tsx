import { useRef, useState } from "react";
import { InputNumber, Modal, Typography } from "antd";
import { FONT_SIZE } from "../../constants/typography";

interface Props {
  /** The title being moved, as shown (`mediaLabel`). */
  label: string;
  /** Its rank now, from 1. */
  position: number;
  /** How many titles the list has: the last rank. */
  count: number;
  /** Moves the title and reports a failure itself; resolves false to keep the dialog open. */
  onMove: (position: number) => Promise<boolean>;
  onClose: () => void;
}

/**
 * "Move to position…" (ranked-lists): a title's new rank, typed. Mounted only
 * while open, so each opening starts from the current rank. Holds while saving.
 */
export function MoveToPositionDialog({ label, position, count, onMove, onClose }: Props) {
  const [value, setValue] = useState<number | null>(position);
  // Enter flushes the field just before its handler runs, ahead of a render.
  const latest = useRef<number | null>(position);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const target = latest.current;
    if (saving || target === null) return;
    if (target === position) { onClose(); return; }
    setSaving(true);
    const moved = await onMove(target);
    setSaving(false);
    if (moved) onClose();
  };

  return (
    <Modal
      title={`Move ${label}`}
      open
      onOk={save}
      okText="Move"
      okButtonProps={{ disabled: value === null }}
      confirmLoading={saving}
      onCancel={saving ? undefined : onClose}
      cancelButtonProps={{ disabled: saving }}
      closable={!saving}
      maskClosable={!saving}
      keyboard={!saving}
    >
      <label htmlFor="move-position" style={{ display: "block", marginBottom: 6 }}>New position, 1 to {count}</label>
      <InputNumber
        id="move-position"
        name="move-position"
        autoComplete="off"
        autoFocus
        min={1}
        max={count}
        precision={0}
        value={value}
        onChange={(next) => { latest.current = next; setValue(next); }}
        onPressEnter={save}
        disabled={saving}
        style={{ width: "100%", maxWidth: 160 }}
      />
      <Typography.Paragraph type="secondary" style={{ fontSize: FONT_SIZE.body, margin: "8px 0 0" }}>
        Now at {position}. The titles in between shift by one.
      </Typography.Paragraph>
    </Modal>
  );
}
