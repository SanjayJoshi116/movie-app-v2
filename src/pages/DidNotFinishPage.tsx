import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Button, Empty, Tag, Typography, theme } from "antd";
import { ArrowLeftOutlined, DeleteOutlined, PauseCircleOutlined, StarFilled } from "@ant-design/icons";
import { useAbandonedContext } from "../context/AbandonedContext";
import { useToast } from "../hooks/useToast";
import { titleKey } from "../utils/titleKey";
import { usePageTitle } from "../hooks/usePageTitle";
import { mediaTypeOf, useLibraryFilters } from "../hooks/useLibraryFilters";
import FilterBar from "../components/FilterBar";
import MediaGrid from "../components/MediaGrid";
import LibraryItemCard from "../components/LibraryItemCard";
import SkeletonCard from "../components/SkeletonCard";
import { LoadError } from "../components/LoadError";
import { ConfirmIconButton } from "../components/ConfirmIconButton";
import { getApiError } from "../utils/apiError";
import { mediaLabel } from "../utils/mediaLabel";
import { stashReturnState } from "../utils/browseReturnState";
import { pageVariants } from "../constants/ui";
import type { AbandonedEntry } from "../types";

const SORT_FNS: Record<string, (a: AbandonedEntry, b: AbandonedEntry) => number> = {
  "added-desc": (a, b) => b.abandonedAt.localeCompare(a.abandonedAt),
  "added-asc": (a, b) => a.abandonedAt.localeCompare(b.abandonedAt),
  "title-asc": (a, b) => a.title.localeCompare(b.title),
  "rating-desc": (a, b) => b.voteAverage - a.voteAverage,
};

/**
 * The "Didn't finish" shelf (did-not-finish): titles the user started and
 * gave up on. They don't count as watched and are never recommended.
 */
function DidNotFinishPage() {
  usePageTitle("Didn't finish");
  const navigate = useNavigate();
  const { token } = theme.useToken();
  const { abandoned, isLoading, error, reload, remove } = useAbandonedContext();
  const { showSuccess, showError } = useToast();

  const { search, setSearch, sortKey, setSortKey, typeFilter, setTypeFilter, filtered, isDefault, resetFilters } =
    useLibraryFilters<AbandonedEntry>({
      keyPrefix: "didntFinish",
      items: abandoned,
      sortFns: SORT_FNS,
      defaultSort: "added-desc",
      getType: mediaTypeOf,
    });

  return (
    <motion.div variants={pageVariants} initial="initial" animate="animate" exit="exit" transition={{ duration: 0.2 }}>
      <Button type="link" icon={<ArrowLeftOutlined />} onClick={() => navigate("/watched")} style={{ paddingLeft: 0 }}>
        Watched
      </Button>
      <Typography.Title level={2} style={{ marginTop: 4 }}>
        Didn't finish ({abandoned.length})
      </Typography.Title>
      <Typography.Paragraph type="secondary">
        Titles you started and stopped. They don't count as watched and won't be recommended to you.
      </Typography.Paragraph>

      {abandoned.length > 0 && (
        <FilterBar
          search={{ value: search, onChange: setSearch, id: "didnt-finish-search", placeholder: "Search title…" }}
          sort={{
            value: sortKey,
            onChange: setSortKey,
            maxWidth: 170,
            options: [
              { label: "Added (newest)", value: "added-desc" },
              { label: "Added (oldest)", value: "added-asc" },
              { label: "Title A–Z", value: "title-asc" },
              { label: "TMDB Rating ↓", value: "rating-desc" },
            ],
          }}
          typeFilter={{ value: typeFilter, onChange: setTypeFilter }}
          showClear={!isDefault}
          onClear={resetFilters}
        />
      )}

      {abandoned.length === 0 && isLoading ? (
        <SkeletonCard count={12} />
      ) : abandoned.length === 0 && error ? (
        <LoadError title="Couldn't load your Didn't finish shelf" onRetry={() => { reload().catch(() => {}); }} />
      ) : abandoned.length === 0 ? (
        <Empty
          image={<PauseCircleOutlined style={{ fontSize: 48, color: token.colorTextTertiary }} />}
          description="Nothing here. To add a title you gave up on, open it and choose Didn't finish."
          style={{ padding: "60px 0" }}
        />
      ) : filtered.length === 0 ? (
        <Empty description={search.trim() ? `No results for "${search}"` : "No items match your filters."} style={{ padding: "40px 0" }} />
      ) : (
        <MediaGrid
          items={filtered}
          keyFn={(item) => titleKey(item.id, item.type)}
          renderCard={(item) => {
            const label = mediaLabel(item.title, item.id);
            const to = `/${item.type}/${item.id}`;
            return (
              <LibraryItemCard
                posterPath={item.posterPath}
                title={label}
                to={to}
                onOpen={() => {
                  const scrollY = window.scrollY;
                  stashReturnState({ scrollY, isReturn: true });
                  navigate(to, { state: { from: "/watched/didnt-finish", scrollY } });
                }}
                tags={
                  <>
                    <Tag color={item.type === "movie" ? "blue" : "purple"} style={{ margin: 0 }}>
                      {item.type === "movie" ? "Movie" : "TV"}
                    </Tag>
                    {item.voteAverage > 0 && (
                      <Tag color="gold" style={{ margin: 0 }}><StarFilled /> {item.voteAverage.toFixed(1)}</Tag>
                    )}
                  </>
                }
                actionButtons={
                  <ConfirmIconButton
                    title="Remove from Didn't finish?"
                    onConfirm={async () => {
                      try {
                        await remove(item.id, item.type);
                        showSuccess("Removed from Didn't finish");
                      } catch (err) {
                        showError(getApiError(err, "Failed to remove from Didn't finish."));
                      }
                    }}
                    okText="Remove"
                    tooltip="Remove"
                    icon={<DeleteOutlined />}
                    danger
                    ariaLabel={`Remove from Didn't finish: ${label}`}
                  />
                }
              />
            );
          }}
        />
      )}
    </motion.div>
  );
}

export default DidNotFinishPage;
