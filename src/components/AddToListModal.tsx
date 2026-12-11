import { useEffect, useState, useMemo } from "react";
import { Modal, Input, List, Tag, Typography, Checkbox, Empty, Button, Spin } from "antd";
import { SearchOutlined, PlusOutlined } from "@ant-design/icons";
import { useListsContext } from "../context/useListsContext";
import { useToast } from "../hooks/useToast";
import { getApiError } from "../utils/apiError";
import { FONT_SIZE } from "../constants/typography";
import { LoadError } from "./LoadError";
import type { MediaType } from "../types";
import { matchesQuery } from "../utils/foldText";

interface Props {
  open: boolean;
  onClose: () => void;
  mediaId: number;
  mediaType: MediaType;
  title: string;
  posterPath: string | null;
  voteAverage: number;
}

export function AddToListModal({ open, onClose, mediaId, mediaType, title, posterPath, voteAverage }: Props) {
  const { lists, isLoading, error, reloadLists, addToList, removeFromList, isInList, createList } = useListsContext();
  const { showSuccess, showError } = useToast();
  const [search, setSearch] = useState("");
  const [newListName, setNewListName] = useState("");
  const [creating, setCreating] = useState(false);

  // The modal body unmounts on close but this component doesn't, so start
  // every opening clean.
  useEffect(() => {
    if (!open) return;
    setSearch("");
    setNewListName("");
  }, [open]);

  const filteredLists = useMemo(() => {
    if (!search.trim()) return lists;
    return lists.filter((l) => matchesQuery(l.name, search));
  }, [lists, search]);

  const handleCreate = async () => {
    const name = newListName.trim();
    if (!name) return;
    setCreating(true);
    try {
      await createList(name, "");
      setNewListName("");
      showSuccess(`Created "${name}"`);
    } catch (err) {
      showError(getApiError(err, "Failed to create list."));
    } finally {
      setCreating(false);
    }
  };

  return (
    <Modal
      title="Add to List"
      open={open}
      onCancel={onClose}
      footer={null}
      destroyOnHidden
    >
      <div style={{ display: "flex", gap: 8, marginBottom: 12, marginTop: 8 }}>
        <Input
          id="add-to-list-new-name"
          name="add-to-list-new-name"
          autoComplete="off"
          placeholder="New list name…"
          value={newListName}
          onChange={(e) => setNewListName(e.target.value)}
          onPressEnter={handleCreate}
          maxLength={60}
        />
        <Button icon={<PlusOutlined />} onClick={handleCreate} loading={creating} disabled={!newListName.trim()}>
          Create
        </Button>
      </div>

      {lists.length > 0 && (
        <Input
          id="add-to-list-search"
          name="add-to-list-search"
          autoComplete="off"
          prefix={<SearchOutlined />}
          placeholder="Search lists…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          allowClear
          style={{ marginBottom: 12 }}
        />
      )}

      {lists.length === 0 && isLoading ? (
        <div style={{ display: "flex", justifyContent: "center", padding: "24px 0" }}><Spin /></div>
      ) : lists.length === 0 && error ? (
        <LoadError title="Couldn't load your lists" onRetry={() => { reloadLists().catch(() => { /* recorded in `error` */ }); }} />
      ) : lists.length === 0 ? (
        <Empty description="No lists yet. Create one above to get started." style={{ padding: "24px 0" }} />
      ) : filteredLists.length === 0 ? (
        <Typography.Text type="secondary">No lists match "{search}".</Typography.Text>
      ) : (
        <List
          dataSource={filteredLists}
          renderItem={(list) => {
            const inList = isInList(list.id, mediaId, mediaType);
            return (
              <List.Item>
                {/* A real labelled checkbox (named after the list), so Tab and
                    Space work and a row click toggles once. */}
                <Checkbox
                  checked={inList}
                  style={{ flex: 1 }}
                  onChange={async () => {
                    try {
                      if (inList) {
                        await removeFromList(list.id, mediaId, mediaType);
                        showSuccess(`Removed from "${list.name}"`);
                      } else {
                        await addToList(list.id, { id: mediaId, type: mediaType, title, posterPath, voteAverage });
                        showSuccess(`Added to "${list.name}"`);
                      }
                    } catch (err) {
                      showError(getApiError(err, "Failed to update list."));
                    }
                  }}
                >
                  <Typography.Text strong>{list.name}</Typography.Text>
                </Checkbox>
                <Tag color="gold" style={{ fontSize: FONT_SIZE.caption, marginInlineEnd: 0 }}>
                  {list.items.length} item{list.items.length !== 1 ? "s" : ""}
                </Tag>
              </List.Item>
            );
          }}
        />
      )}
    </Modal>
  );
}

