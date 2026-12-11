import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Typography, Button, Modal, Form, Input, Card, Row, Col, Empty,
  Space, Popconfirm, Tag, Spin,
} from "antd";
import {
  PlusOutlined, DeleteOutlined, UnorderedListOutlined, UploadOutlined,
} from "@ant-design/icons";

import { LoadError } from "../components/LoadError";
import { useListsContext } from "../context/useListsContext";
import type { UserList } from "../types";
import { formatDateInTz } from "../utils/formatDate";
import { InfoTooltip } from "../components/InfoTooltip";
import { FONT_SIZE } from "../constants/typography";
import CSVListImportModal from "../components/lists/CSVListImportModal";
import { StartEmpty } from "../components/StartEmpty";
import FilterBar from "../components/FilterBar";
import { POSTER_URL, pageVariants, RATING_GOLD } from "../constants/ui";
import { useToast } from "../hooks/useToast";
import { getApiError } from "../utils/apiError";
import { PosterPlaceholder } from "../components/PosterPlaceholder";
import { useLibraryFilters } from "../hooks/useLibraryFilters";
import CardLink from "../components/CardLink";
import { usePageTitle } from "../hooks/usePageTitle";

type SortKey = "created-desc" | "created-asc" | "name-asc" | "items-desc";

const SORT_FNS: Record<SortKey, (a: UserList, b: UserList) => number> = {
  "created-desc": (a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""),
  "created-asc": (a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? ""),
  "name-asc": (a, b) => a.name.localeCompare(b.name),
  "items-desc": (a, b) => b.items.length - a.items.length,
};

function ListsPage() {
  usePageTitle("My Lists");
  const navigate = useNavigate();
  const { lists, isLoading, error: loadError, reloadLists, createList, deleteList } = useListsContext();
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [importListOpen, setImportListOpen] = useState(false);
  const [form] = Form.useForm();
  const { showSuccess, showError } = useToast();

  const {
    search, setSearch, sortKey, setSortKey, filtered: filteredLists, isDefault, resetFilters,
  } = useLibraryFilters<UserList>({
    keyPrefix: "lists",
    items: lists,
    sortFns: SORT_FNS,
    defaultSort: "created-desc",
    getTitle: (l) => l.name,
  });

  const [creating, setCreating] = useState(false);
  const handleCreate = () => {
    if (creating) return;
    form.validateFields().then(async (values) => {
      setCreating(true);
      try {
        await createList(values.name, values.description || "");
        form.resetFields();
        setCreateModalOpen(false);
        showSuccess("List created");
      } catch (err) {
        showError(getApiError(err, "Failed to create list."));
      } finally {
        setCreating(false);
      }
    });
  };

  return (
    <motion.div
      variants={pageVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      transition={{ duration: 0.2 }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 24, flexWrap: "wrap", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <UnorderedListOutlined style={{ fontSize: 24, color: RATING_GOLD }} />
          <Typography.Title level={2} style={{ margin: 0 }}>My Lists</Typography.Title>
        </div>
        <Space wrap>
          <Button icon={<UploadOutlined />} onClick={() => setImportListOpen(true)} size="small">
            Import to List
          </Button>
          <InfoTooltip title={<>CSV needs columns <code>id</code> (TMDB ID) and <code>title</code> — matches the format in the import dialog.</>} />
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreateModalOpen(true)}>
            New List
          </Button>
        </Space>
      </div>

      {lists.length > 0 && (
        <FilterBar
          search={{ value: search, onChange: setSearch, id: "lists-search", placeholder: "Search lists…" }}
          sort={{
            value: sortKey,
            onChange: setSortKey,
            maxWidth: 180,
            options: [
              { label: "Created (newest)", value: "created-desc" },
              { label: "Created (oldest)", value: "created-asc" },
              { label: "Name A–Z", value: "name-asc" },
              { label: "Item count ↓", value: "items-desc" },
            ],
          }}
          showClear={!isDefault}
          onClear={resetFilters}
        />
      )}

      {/* Only the first load blanks the page: a background reload keeps the grid. */}
      {isLoading && lists.length === 0 ? (
        <div style={{ display: "flex", justifyContent: "center", paddingTop: 80 }}>
          <Spin size="large" />
        </div>
      ) : lists.length === 0 && loadError ? (
        <LoadError title="Couldn't load your lists" onRetry={() => { reloadLists().catch(() => {}); }} />
      ) : lists.length === 0 ? (
        <StartEmpty
          icon={<UnorderedListOutlined className="accent-figure" style={{ fontSize: 48 }} />}
          description="No lists yet. Make one for a theme, a marathon or a friend's recommendations."
          actions={[
            { key: "create", label: "Create a list", icon: <PlusOutlined />, onClick: () => setCreateModalOpen(true) },
            { key: "import", label: "Import a list from CSV", icon: <UploadOutlined />, onClick: () => setImportListOpen(true) },
          ]}
          hint={
            <Typography.Text type="secondary">
              A movie in a collection can also save the whole collection as a list from its page.
            </Typography.Text>
          }
        />
      ) : filteredLists.length === 0 ? (
        <Empty
          description={search.trim() ? `No lists match "${search}".` : "No lists match your filters."}
          style={{ padding: "40px 0" }}
        />
      ) : (
        <Row gutter={[16, 16]}>
          {filteredLists.map((list) => (
            <Col key={list.id} xs={12} sm={8} md={4} lg={4}>
              <Card
                hoverable
                className="glass-card"
                style={{ height: "100%", cursor: "pointer" }}
                onClick={() => navigate(`/lists/${list.id}`)}
                cover={
                  // Poster-only link (the card holds a Delete button): Tab/Enter
                  // and Ctrl-click work. The card's mouse onClick stays.
                  <CardLink to={`/lists/${list.id}`} label={list.name} stopPropagation>
                    {list.items[0]?.posterPath ? (
                      <img
                        src={`${POSTER_URL}${list.items[0].posterPath}`}
                        alt=""
                        loading="lazy"
                        className="movie-poster-img"
                        style={{ aspectRatio: "2 / 3", objectFit: "cover" }}
                      />
                    ) : (
                      <PosterPlaceholder className="movie-poster-img" style={{ aspectRatio: "2 / 3" }} />
                    )}
                  </CardLink>
                }
                actions={[
                  // The confirm's popup is portaled, but React events still
                  // bubble to the card's onClick: stop OK/Cancel here, or
                  // either one opens the list.
                  <span key="delete" onClick={(e) => e.stopPropagation()}>
                    <Popconfirm
                      title={`Delete "${list.name}"?`}
                      description="This will permanently remove the list and all its items."
                      onConfirm={async () => {
                        try {
                          await deleteList(list.id);
                          showSuccess("List deleted");
                        } catch (err) {
                          showError(getApiError(err, "Failed to delete list."));
                        }
                      }}
                      okText="Delete"
                      okType="danger"
                      cancelText="Cancel"
                    >
                      <Button type="link" danger icon={<DeleteOutlined />} size="small">
                        Delete
                      </Button>
                    </Popconfirm>
                  </span>,
                ]}
              >
                <Typography.Text strong style={{ fontSize: FONT_SIZE.emphasis, display: "block", marginBottom: 4 }}>
                  {list.name}
                </Typography.Text>
                {list.description && (
                  <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.body, display: "block", marginBottom: 6 }}>
                    {list.description}
                  </Typography.Text>
                )}
                <Space size={4}>
                  <Tag color="gold">{list.items.length} item{list.items.length !== 1 ? "s" : ""}</Tag>
                  <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.caption }}>
                    {formatDateInTz(list.createdAt)}
                  </Typography.Text>
                </Space>
              </Card>
            </Col>
          ))}
        </Row>
      )}

      {/* Create List Modal */}
      <Modal
        title="Create New List"
        open={createModalOpen}
        onOk={handleCreate}
        // Holds while the create runs: closing would drop what was typed
        // before a failure could be retried.
        onCancel={() => { if (creating) return; setCreateModalOpen(false); form.resetFields(); }}
        okText="Create"
        confirmLoading={creating}
        closable={!creating}
        maskClosable={!creating}
        keyboard={!creating}
        cancelButtonProps={{ disabled: creating }}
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

      <CSVListImportModal open={importListOpen} onClose={() => setImportListOpen(false)} />
    </motion.div>
  );
}

export default ListsPage;
