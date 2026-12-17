import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Typography, Button, Modal, Form, Input, Empty, Space, Popconfirm, Switch, Tag, Spin, Tooltip,
} from "antd";
import {
  LeftOutlined, EditOutlined, DeleteOutlined, DownloadOutlined, UploadOutlined, ClearOutlined, StarFilled,
  CopyOutlined, MergeCellsOutlined, ArrowUpOutlined, ArrowDownOutlined, NumberOutlined,
} from "@ant-design/icons";
import { useListsContext } from "../context/useListsContext";
import { useToast } from "../hooks/useToast";
import { mediaTypeOf, titleAndNote, useLibraryFilters } from "../hooks/useLibraryFilters";
import { downloadCSV } from "../utils/export";
import { getApiError } from "../utils/apiError";
import { EntryGoneError, entryGoneMessage } from "../utils/entryGone";
import { SessionEndedError } from "../api/userApi";
import { mediaLabel } from "../utils/mediaLabel";
import LibraryItemCard from "../components/LibraryItemCard";
import { LoadError } from "../components/LoadError";
import { ConfirmIconButton } from "../components/ConfirmIconButton";
import { NoteButton, NoteDialog } from "../components/NoteDialog";
import FilterBar from "../components/FilterBar";
import MediaGrid from "../components/MediaGrid";
import CSVListImportModal from "../components/lists/CSVListImportModal";
import { SaveAsListDialog } from "../components/lists/SaveAsListDialog";
import { MergeListDialog } from "../components/lists/MergeListDialog";
import { MoveToPositionDialog } from "../components/lists/MoveToPositionDialog";
import { LibrarySelectTools, SelectButton } from "../components/LibrarySelectTools";
import { useSelectMode } from "../hooks/useSelection";
import { compareRank } from "../utils/compareRank";
import { titleKey } from "../utils/titleKey";
import { FONT_SIZE } from "../constants/typography";
import { pageVariants } from "../constants/ui";
import type { UserListEntry, WatchlistEntry } from "../types";
import { detailPageTitle, usePageTitle } from "../hooks/usePageTitle";

const SORT_FNS = {
  "added-desc": (a: WatchlistEntry, b: WatchlistEntry) => (b.addedAt ?? "").localeCompare(a.addedAt ?? ""),
  "added-asc": (a: WatchlistEntry, b: WatchlistEntry) => (a.addedAt ?? "").localeCompare(b.addedAt ?? ""),
  "title-asc": (a: WatchlistEntry, b: WatchlistEntry) => a.title.localeCompare(b.title),
  "rating-desc": (a: WatchlistEntry, b: WatchlistEntry) => (b.voteAverage ?? 0) - (a.voteAverage ?? 0),
};

// ranked-lists: a ranked list's extra sort, and its default. One without a rank goes last.
const RANKED_SORT_FNS = {
  ...SORT_FNS,
  rank: compareRank,
};

const SORT_OPTIONS = [
  { label: "Added (newest)", value: "added-desc" },
  { label: "Added (oldest)", value: "added-asc" },
  { label: "Title A–Z", value: "title-asc" },
  { label: "TMDB Rating ↓", value: "rating-desc" },
];
const RANKED_SORT_OPTIONS = [{ label: "Rank", value: "rank" }, ...SORT_OPTIONS];

/** The item a dialog or a move acts on. */
type ItemTarget = Pick<WatchlistEntry, "id" | "type"> & { label: string };
type MoveButton = "up" | "down" | "to";
const moveButtonId = (key: string, button: MoveButton) => `move-${button}-${key}`;

// One source for the tab title and the page's own headings.
const LIST_HEADINGS = { generic: "List", notFound: "List not found", failed: "Couldn't load your lists" };

function ListDetailPage() {
  const { id } = useParams<{ id: string }>();
  const listId = Number(id);
  const navigate = useNavigate();
  const { showSuccess, showError } = useToast();
  const {
    lists, isLoading, error: loadError, reloadLists, deleteList, updateList, removeFromList, clearList, removeManyFromList,
    setItemNote, setRanked, moveInList,
  } = useListsContext();
  // item-notes: the item whose note dialog is open; its note is read live.
  const [noteTarget, setNoteTarget] = useState<ItemTarget | null>(null);
  const list = lists.find((l) => l.id === listId) ?? null;
  // A merge deleting this list: hold a spinner, not "not found", until the
  // dialog navigates away.
  const [leaving, setLeaving] = useState(false);
  usePageTitle(...detailPageTitle({
    validId: Number.isInteger(listId) && listId > 0,
    loading: (isLoading || leaving) && !list,
    error: list ? null : loadError ? "failed" : "not-found",
    name: list?.name,
  }, LIST_HEADINGS));

  const [editOpen, setEditOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [duplicateOpen, setDuplicateOpen] = useState(false);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [form] = Form.useForm();

  const {
    search, setSearch, sortKey, setSortKey, typeFilter, setTypeFilter,
    filtered: filteredItems, isDefault, resetFilters,
  } = useLibraryFilters<UserListEntry>({
    keyPrefix: `listdetail_${listId}`,
    items: list?.items ?? [],
    sortFns: list?.ranked ? RANKED_SORT_FNS : SORT_FNS,
    defaultSort: list?.ranked ? "rank" : "added-desc",
    getType: mediaTypeOf,
    getSearchText: titleAndNote,
  });
  // Select mode (library-bulk-actions): a list page shows every item at once.
  const select = useSelectMode(filteredItems, [listId, search, sortKey, typeFilter].join("|"));

  // ranked-lists: only where every title shows in rank order does "up" mean one rank.
  const canMove = list?.ranked === true && isDefault;
  const [ranking, setRanking] = useState(false);
  const [moveTarget, setMoveTarget] = useState<ItemTarget | null>(null);
  // The last move, announced to screen readers, and whose button takes the focus back.
  const [moved, setMoved] = useState<{ key: string; button: MoveButton; text: string } | null>(null);
  useEffect(() => {
    if (!moved) return;
    // The card moved in the document, which drops its button's focus. Focus
    // the user put elsewhere meanwhile (a dialog, another card) stays there.
    const active = document.activeElement;
    const buttons = (["up", "down", "to"] as const).map((b) => document.getElementById(moveButtonId(moved.key, b)));
    if (active && active !== document.body && !buttons.includes(active as HTMLElement)) return;
    const own = document.getElementById(moveButtonId(moved.key, moved.button)) as HTMLButtonElement | null;
    // At either end the button pressed is off: its opposite is the next useful one.
    const target = own?.disabled
      ? document.getElementById(moveButtonId(moved.key, moved.button === "up" ? "down" : "up"))
      : own;
    target?.focus();
  }, [moved]);

  const handleRanked = async (ranked: boolean) => {
    if (!list || ranking) return;
    setRanking(true);
    try {
      await setRanked(list.id, ranked);
      // Show the ranking just made, whatever the page was sorted by.
      if (ranked) setSortKey("rank");
    } catch (err) {
      if (!(err instanceof SessionEndedError)) {
        showError(getApiError(err, ranked ? "Couldn't rank the list." : "Couldn't switch ranking off."));
      }
    } finally {
      setRanking(false);
    }
  };

  const moveTo = async (item: ItemTarget, position: number, button: MoveButton): Promise<boolean> => {
    if (!list) return false;
    try {
      await moveInList(list.id, item.id, item.type, position);
      setMoved({ key: titleKey(item.id, item.type), button, text: `${item.label} moved to position ${position}` });
      return true;
    } catch (err) {
      if (!(err instanceof SessionEndedError)) {
        showError(err instanceof EntryGoneError
          ? entryGoneMessage(err, item.label)
          : getApiError(err, `Couldn't move ${item.label}.`));
      }
      return false;
    }
  };

  const handleExport = () => {
    if (!list) return;
    const rows = list.items.map((i) => ({
      list: list.name,
      title: i.title,
      type: i.type,
      tmdb_id: i.id,
      vote_average: i.voteAverage,
      added_at: i.addedAt,
      note: i.note ?? "",
      ...(list.ranked ? { position: i.position ?? "" } : {}),
    }));
    downloadCSV(rows, `${list.name.replace(/\s+/g, "_")}.csv`);
  };

  const openEdit = () => {
    if (!list) return;
    form.setFieldsValue({ name: list.name, description: list.description });
    setEditOpen(true);
  };

  const [saving, setSaving] = useState(false);
  const handleEditSubmit = () => {
    if (!list || saving) return;
    form.validateFields().then(async (values) => {
      setSaving(true);
      try {
        await updateList(list.id, values);
        showSuccess("List updated");
        setEditOpen(false);
      } catch (err) {
        showError(getApiError(err, "Failed to update list."));
      } finally {
        setSaving(false);
      }
    });
  };

  // Only block the page while there's nothing to show yet: a background reload
  // (e.g. after importing into this list) must not unmount the open modal.
  if (!list && (isLoading || leaving)) {
    return (
      <div style={{ display: "flex", justifyContent: "center", paddingTop: 80 }}>
        <Spin size="large" />
      </div>
    );
  }

  if (!list) {
    return (
      <div className="detail-container">
        <Button icon={<LeftOutlined />} onClick={() => navigate("/lists")} style={{ marginBottom: 16 }}>
          Back
        </Button>
        {loadError ? (
          <LoadError title={LIST_HEADINGS.failed} onRetry={() => { reloadLists().catch(() => {}); }} />
        ) : (
          <LoadError notFound title={LIST_HEADINGS.notFound} subTitle="It may have been deleted, or the link is wrong." />
        )}
      </div>
    );
  }

  return (
    <motion.div
      variants={pageVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      transition={{ duration: 0.2 }}
    >
      <div className="detail-container" style={{ paddingBottom: 16 }}>
        <Button icon={<LeftOutlined />} onClick={() => navigate("/lists")} style={{ marginBottom: 16 }}>
          Back
        </Button>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12, marginBottom: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Typography.Title level={2} style={{ margin: 0 }}>{list.name}</Typography.Title>
            <Tooltip title="Edit list">
              <Button type="text" icon={<EditOutlined />} onClick={openEdit} aria-label="Edit list" />
            </Tooltip>
          </div>
          <Space wrap>
            <Button icon={<DownloadOutlined />} onClick={handleExport} disabled={list.items.length === 0}>
              Export CSV
            </Button>
            <Button icon={<UploadOutlined />} onClick={() => setImportOpen(true)}>
              Import to This List
            </Button>
            {!select.active && <SelectButton onClick={select.start} disabled={filteredItems.length === 0} />}
            <Button icon={<CopyOutlined />} onClick={() => setDuplicateOpen(true)}>
              Duplicate
            </Button>
            <Button icon={<MergeCellsOutlined />} onClick={() => setMergeOpen(true)} disabled={list.items.length === 0}>
              Merge into…
            </Button>
            <Popconfirm
              title="Clear all items from this list?"
              description="The list will remain but all items will be removed."
              onConfirm={async () => {
                try {
                  await clearList(list.id);
                  showSuccess("List cleared");
                } catch (err) {
                  showError(getApiError(err, "Failed to clear list."));
                }
              }}
              okText="Clear All"
              okType="danger"
              cancelText="Cancel"
            >
              <Button danger icon={<ClearOutlined />} disabled={list.items.length === 0}>
                Clear All
              </Button>
            </Popconfirm>
            <Popconfirm
              title={`Delete "${list.name}"?`}
              description="This will permanently remove the list and all its items."
              onConfirm={async () => {
                try {
                  await deleteList(list.id);
                  showSuccess("List deleted");
                  navigate("/lists");
                } catch (err) {
                  showError(getApiError(err, "Failed to delete list."));
                }
              }}
              okText="Delete"
              okType="danger"
              cancelText="Cancel"
            >
              <Button danger icon={<DeleteOutlined />}>
                Delete List
              </Button>
            </Popconfirm>
          </Space>
        </div>

        {list.description && (
          <Typography.Text type="secondary" style={{ display: "block", marginBottom: 16, fontSize: FONT_SIZE.body }}>
            {list.description}
          </Typography.Text>
        )}

        <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "4px 8px", marginBottom: 16 }}>
          <Switch id="list-ranked" checked={list.ranked === true} loading={ranking} onChange={handleRanked} />
          <label htmlFor="list-ranked">Ranked</label>
          {list.ranked && !canMove && (
            <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.body }}>
              To move titles, sort by rank and clear the filters.
            </Typography.Text>
          )}
        </div>
        <div role="status" className="visually-hidden">{moved?.text}</div>

        {list.items.length > 0 && (
          <FilterBar
            search={{ value: search, onChange: setSearch, id: "list-detail-search", placeholder: "Search title…" }}
            sort={{
              value: sortKey,
              onChange: setSortKey,
              maxWidth: 170,
              options: list.ranked ? RANKED_SORT_OPTIONS : SORT_OPTIONS,
            }}
            typeFilter={{ value: typeFilter, onChange: setTypeFilter }}
            showClear={!isDefault}
            onClear={resetFilters}
          />
        )}

        {list.items.length === 0 ? (
          <Empty
            description={`"${list.name}" is empty. Add items from movie or TV detail pages, or import a CSV.`}
            style={{ padding: "40px 0" }}
          />
        ) : filteredItems.length === 0 ? (
          <Empty
            description={search.trim() ? `No results for "${search}"` : "No items match your filters."}
            style={{ padding: "40px 0" }}
          />
        ) : (
          <>
          {select.active && (
            <LibrarySelectTools
              select={select}
              pageCount={filteredItems.length}
              collection="list"
              listId={list.id}
              onRemove={(titles) => removeManyFromList(list.id, titles)}
            />
          )}
          <MediaGrid
            items={filteredItems}
            colSpan={{ md: 4 }}
            keyFn={(item) => `${item.type}-${item.id}`}
            renderCard={(item) => {
              const label = mediaLabel(item.title, item.id);
              const key = titleKey(item.id, item.type);
              const target = { id: item.id, type: item.type, label };
              const rank = list.ranked ? item.position : null;
              return (
                <LibraryItemCard
                  posterPath={item.posterPath}
                  title={label}
                  to={`/${item.type}/${item.id}`}
                  selectable={select.active}
                  selected={select.active && select.isSelected(item)}
                  onSelect={(shift) => select.selection.toggle(titleKey(item.id, item.type), { shift })}
                  onOpen={() => navigate(item.type === "movie" ? `/movie/${item.id}` : `/tv/${item.id}`, { state: { from: `/lists/${list.id}` } })}
                  note={item.note}
                  rank={rank}
                  tags={
                    <>
                      <Tag color={item.type === "movie" ? "blue" : "purple"} style={{ margin: 0 }}>
                        {item.type === "movie" ? "Movie" : "TV"}
                      </Tag>
                      {item.voteAverage != null && (
                        <Tag color="gold" style={{ margin: 0 }}>
                          <StarFilled /> {item.voteAverage.toFixed(1)}
                        </Tag>
                      )}
                    </>
                  }
                  actionButtons={
                    <>
                    {canMove && rank != null && (
                      <>
                        <Tooltip title="Move up">
                          <Button
                            id={moveButtonId(key, "up")} type="text" size="small" icon={<ArrowUpOutlined />}
                            aria-label={`Move ${label} up`} disabled={rank <= 1}
                            onClick={() => { void moveTo(target, rank - 1, "up"); }}
                          />
                        </Tooltip>
                        <Tooltip title="Move down">
                          <Button
                            id={moveButtonId(key, "down")} type="text" size="small" icon={<ArrowDownOutlined />}
                            aria-label={`Move ${label} down`} disabled={rank >= list.items.length}
                            onClick={() => { void moveTo(target, rank + 1, "down"); }}
                          />
                        </Tooltip>
                        <Tooltip title="Move to position…">
                          <Button
                            id={moveButtonId(key, "to")} type="text" size="small" icon={<NumberOutlined />}
                            aria-label={`Move ${label} to position…`} disabled={list.items.length < 2}
                            onClick={() => setMoveTarget(target)}
                          />
                        </Tooltip>
                      </>
                    )}
                    <NoteButton note={item.note} label={label} onClick={() => setNoteTarget(target)} />
                    <ConfirmIconButton
                      title="Remove from list?"
                      onConfirm={async () => {
                        try {
                          await removeFromList(list.id, item.id, item.type);
                        } catch (err) {
                          showError(getApiError(err, "Failed to remove from list."));
                        }
                      }}
                      okText="Remove"
                      tooltip="Remove"
                      icon={<DeleteOutlined />}
                      danger
                      ariaLabel={`Remove from list: ${label}`}
                    />
                    </>
                  }
                />
              );
            }}
          />
          </>
        )}
      </div>

      {list && (
        <NoteDialog
          open={noteTarget !== null}
          label={noteTarget?.label ?? ""}
          note={(noteTarget && list.items.find((i) => i.id === noteTarget.id && i.type === noteTarget.type)?.note) || ""}
          onSave={async (note) => { if (noteTarget) await setItemNote(list.id, noteTarget.id, noteTarget.type, note); }}
          onClose={() => setNoteTarget(null)}
        />
      )}

      {moveTarget && (
        <MoveToPositionDialog
          label={moveTarget.label}
          position={list.items.find((i) => i.id === moveTarget.id && i.type === moveTarget.type)?.position ?? 1}
          count={list.items.length}
          onMove={(position) => moveTo(moveTarget, position, "to")}
          onClose={() => setMoveTarget(null)}
        />
      )}

      <Modal
        title="Edit List"
        open={editOpen}
        onOk={handleEditSubmit}
        // Holds while the save runs, so a failure keeps what was typed.
        onCancel={() => { if (!saving) setEditOpen(false); }}
        okText="Save"
        confirmLoading={saving}
        closable={!saving}
        maskClosable={!saving}
        keyboard={!saving}
        cancelButtonProps={{ disabled: saving }}
      >
        <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item
            name="name"
            label="List Name"
            rules={[{ required: true, message: "Please enter a list name" }]}
          >
            <Input placeholder="e.g. Horror Favorites, Date Night Movies" maxLength={60} />
          </Form.Item>
          <Form.Item name="description" label="Description (optional)">
            <Input.TextArea placeholder="What's this list for?" maxLength={200} rows={2} />
          </Form.Item>
        </Form>
      </Modal>

      <CSVListImportModal open={importOpen} onClose={() => setImportOpen(false)} lockedListId={list.id} />
      {duplicateOpen && <SaveAsListDialog
        open
        onClose={() => setDuplicateOpen(false)}
        heading="Duplicate list"
        defaultName={`${list.name} (copy)`}
        defaultDescription={list.description}
        titles={list.items}
        keepDates
        keepNotes
        ranked={list.ranked}
        allowEmpty
        onSaved={(copy) => navigate(`/lists/${copy.id}`)}
      />}
      {mergeOpen && <MergeListDialog
        open
        onClose={() => setMergeOpen(false)}
        source={list}
        onSourceDeleting={() => setLeaving(true)}
        onSourceDeleted={() => navigate("/lists")}
      />}
    </motion.div>
  );
}

export default ListDetailPage;
