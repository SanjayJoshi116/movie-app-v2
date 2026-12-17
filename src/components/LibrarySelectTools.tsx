import { useState } from "react";
import { Button, Popconfirm } from "antd";
import { CheckOutlined, DeleteOutlined, EyeOutlined, PlusOutlined } from "@ant-design/icons";
import { SelectionBar } from "./SelectionBar";
import { BulkAddToListDialog } from "./lists/BulkAddToListDialog";
import { BulkMarkWatchedDialog } from "./BulkMarkWatchedDialog";
import { useToast } from "../hooks/useToast";
import { SessionEndedError } from "../api/userApi";
import { getApiError } from "../utils/apiError";
import type { RemoveManyResult } from "../utils/removeMany";
import type { useSelectMode } from "../hooks/useSelection";
import type { LibraryTitle } from "../types";

export type SelectableTitle = LibraryTitle;

interface Props<T extends SelectableTitle> {
  select: ReturnType<typeof useSelectMode<T>>;
  /** Cards on the current page. */
  pageCount: number;
  /** "watchlist", "watched history", "list": named in the confirm. */
  collection: string;
  onRemove: (titles: T[]) => Promise<RemoveManyResult>;
  /** What else removing the selection takes with it, for the confirm. */
  removeWarning?: string;
  /** Watchlist only: mark the selection watched together. */
  canMarkWatched?: boolean;
  /** A list page: not offered as an "Add to list" target. */
  listId?: number;
}

/** The "Select" button that enters a library page's select mode. */
export function SelectButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <Button size="small" icon={<CheckOutlined aria-hidden />} onClick={onClick} disabled={disabled}>
      Select
    </Button>
  );
}

/**
 * A library page's select-mode bar and its actions (library-bulk-actions):
 * Add to list, Mark watched (Watchlist), and Remove, confirmed with the count.
 * The dialogs mount only while open, since they read contexts the page may
 * not otherwise need.
 */
export function LibrarySelectTools<T extends SelectableTitle>({
  select, pageCount, collection, onRemove, removeWarning, canMarkWatched, listId,
}: Props<T>) {
  const { showSuccess, showError } = useToast();
  const [dialog, setDialog] = useState<"list" | "watched" | null>(null);
  const [removing, setRemoving] = useState(false);
  const { selectedItems, selection } = select;
  const none = selection.count === 0;

  const remove = async () => {
    setRemoving(true);
    try {
      const { removed, failed } = await onRemove(selectedItems);
      if (failed > 0) showError(`${removed} removed; ${failed} couldn't be removed. Please try again.`);
      else showSuccess(`${removed} removed from your ${collection}.`);
      select.done();
    } catch (err) {
      if (err instanceof SessionEndedError) return;
      showError(getApiError(err, "Couldn't remove these titles. Please try again."));
    } finally {
      setRemoving(false);
    }
  };

  return (
    <>
      <SelectionBar count={selection.count} pageCount={pageCount} onSelectAll={selection.selectAll} onDone={select.done}>
        <Button size="small" icon={<PlusOutlined aria-hidden />} disabled={none} onClick={() => setDialog("list")}>
          Add to list
        </Button>
        {canMarkWatched && (
          <Button size="small" icon={<EyeOutlined aria-hidden />} disabled={none} onClick={() => setDialog("watched")}>
            Mark watched
          </Button>
        )}
        <Popconfirm
          title={`Remove ${selection.count} ${selection.count === 1 ? "title" : "titles"} from your ${collection}?`}
          description={removeWarning}
          onConfirm={remove}
          okText="Remove"
          okType="danger"
          cancelText="Cancel"
          disabled={none}
        >
          <Button size="small" danger icon={<DeleteOutlined aria-hidden />} disabled={none} loading={removing}>
            Remove
          </Button>
        </Popconfirm>
      </SelectionBar>
      {dialog === "list" && (
        <BulkAddToListDialog
          open
          titles={selectedItems}
          excludeListId={listId}
          onClose={() => setDialog(null)}
          onDone={select.done}
        />
      )}
      {dialog === "watched" && (
        <BulkMarkWatchedDialog open titles={selectedItems} onClose={() => setDialog(null)} onDone={select.done} />
      )}
    </>
  );
}
