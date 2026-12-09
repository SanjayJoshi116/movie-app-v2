import { useEffect } from "react";
import type { ReactNode } from "react";
import { Button, Space, Typography } from "antd";

interface Props {
  /** Selected titles. */
  count: number;
  /** Cards on the current page. */
  pageCount: number;
  onSelectAll: () => void;
  /** Leaves select mode (Done, Escape); the caller clears the selection. */
  onDone: () => void;
  /** The page's actions on the selection; disabled by the caller when count is 0. */
  children: ReactNode;
}

/**
 * The bar shown in a library page's select mode (library-bulk-actions): the
 * count, "Select all on this page", the actions, and Done. Escape leaves too,
 * unless it was meant for an open dialog, popover or dropdown.
 */
export function SelectionBar({ count, pageCount, onSelectAll, onDone, children }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      const target = e.target as Element | null;
      if (target?.closest?.(".ant-modal-wrap, .ant-popover, .ant-select-dropdown, .ant-dropdown")) return;
      if (document.querySelector(".ant-modal-wrap:not([style*='display: none'])")) return;
      onDone();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onDone]);

  return (
    <div
      role="toolbar"
      aria-label="Selected titles"
      style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 16 }}
    >
      <Typography.Text strong aria-live="polite">
        {count} selected
      </Typography.Text>
      <Button size="small" onClick={onSelectAll} disabled={pageCount === 0 || count === pageCount}>
        Select all on this page
      </Button>
      <Space wrap size={8}>{children}</Space>
      <Button size="small" type="primary" onClick={onDone}>
        Done
      </Button>
    </div>
  );
}
