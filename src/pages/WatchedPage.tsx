import { useState, useEffect, useMemo, useContext } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AbandonedContext } from "../context/AbandonedContext";
import { motion } from "framer-motion";
import {
  Button, Tag, Typography, Empty, Space, Popconfirm, Pagination,
} from "antd";
import {
  StarFilled, EyeFilled, EyeOutlined, ClearOutlined, DownloadOutlined, UnorderedListOutlined,
} from "@ant-design/icons";
import { useAppContext } from "../context/useAppContext";
import { useWatchedContext } from "../context/WatchedContext";
import { useToast } from "../hooks/useToast";
import { downloadCSV } from "../utils/export";
import { getApiError } from "../utils/apiError";
import { mediaLabel } from "../utils/mediaLabel";
import { formatWatchedDate } from "../utils/formatDate";
import { InfoTooltip } from "../components/InfoTooltip";
import LibraryItemCard from "../components/LibraryItemCard";
import SkeletonCard from "../components/SkeletonCard";
import { LoadError } from "../components/LoadError";
import { RateQueuePrompt } from "../components/RateQueuePrompt";
import MediaGrid from "../components/MediaGrid";
import { ConfirmIconButton } from "../components/ConfirmIconButton";
import FilterBar from "../components/FilterBar";
import { SaveAsListDialog } from "../components/lists/SaveAsListDialog";
import { LibrarySelectTools, SelectButton } from "../components/LibrarySelectTools";
import { useSelectMode } from "../hooks/useSelection";
import { titleKey } from "../utils/titleKey";
import { mediaTypeOf, useLibraryFilters } from "../hooks/useLibraryFilters";
import { FONT_SIZE } from "../constants/typography";
import { pageVariants, WATCHED_GREEN } from "../constants/ui";
import type { WatchedEntry } from "../types";
import { parseIntParam } from "../utils/queryParams";
import { usePageTitle } from "../hooks/usePageTitle";
import { useScrollBehavior } from "../hooks/useScrollBehavior";

const PAGE_SIZES = [12, 24, 48, 96] as const;

const SORT_FNS: Record<string, (a: WatchedEntry, b: WatchedEntry) => number> = {
  "watched-desc": (a, b) => (b.watchedAt ?? "").localeCompare(a.watchedAt ?? ""),
  "title-asc": (a, b) => a.title.localeCompare(b.title),
  "tmdb-desc": (a, b) => (b.voteAverage ?? 0) - (a.voteAverage ?? 0),
};

function WatchedPage() {
  const scrollBehavior = useScrollBehavior();
  usePageTitle("Watched");
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { watchedList, removeFromWatched, clearAllWatched, getRating, allRatings } = useAppContext();
  const { isLoading, hasLoaded, error: loadError, reload, removeMany } = useWatchedContext();
  const { showSuccess, showError } = useToast();
  const [clearing, setClearing] = useState(false);
  const [saveListOpen, setSaveListOpen] = useState(false);
  // Read directly: page tests render without the shelf's provider.
  const shelf = useContext(AbandonedContext);
  // The count only once the shelf has loaded: "(0)" while loading or after a
  // failed load would claim an empty shelf.
  const abandonedCount = shelf?.hasLoaded ? shelf.abandoned.length : undefined;

  // Memoized: a new object each render would re-filter and re-sort the whole
  // history on every render (useLibraryFilters keys its memo on it). Keyed on
  // allRatings too: getRating is stable (it reads a ref), so a rating change
  // must still re-sort "My Rating".
  const sortFns = useMemo<Record<string, (a: WatchedEntry, b: WatchedEntry) => number>>(() => ({
    ...SORT_FNS,
    "my-rating-desc": (a, b) => (getRating(b.id, b.type)?.userRating ?? 0) - (getRating(a.id, a.type)?.userRating ?? 0),
  }), [getRating, allRatings]); // eslint-disable-line react-hooks/exhaustive-deps

  const { search, setSearch, sortKey, setSortKey, typeFilter, setTypeFilter, filtered, isDefault, resetFilters } =
    useLibraryFilters<WatchedEntry>({
      keyPrefix: "watched",
      items: watchedList,
      sortFns,
      defaultSort: "watched-desc",
      getType: mediaTypeOf,
    });

  // A hand-edited ?page=-2 or ?pageSize=1.5 falls back instead of slicing oddly.
  const page = parseIntParam(searchParams.get("page"), { fallback: 1, min: 1 });
  const pageSize = parseIntParam(searchParams.get("pageSize"), { fallback: 48, allowed: PAGE_SIZES });

  const setPageState = (p: number, ps: number) => {
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      if (p === 1) next.delete("page"); else next.set("page", String(p));
      if (ps === 48) next.delete("pageSize"); else next.set("pageSize", String(ps));
      return next;
    }, { replace: true });
  };

  // Unmarking (or filtering away) the last items on the last page would leave
  // a blank grid; move back to the last page that still has items. Only once
  // loaded, so a ?page=3 deep link isn't clamped against the initial empty list.
  // A failed reload that kept the list still clamps (hasLoaded stays true).
  const lastPage = Math.max(1, Math.ceil(filtered.length / pageSize));
  useEffect(() => {
    if (!isLoading && hasLoaded && page > lastPage) setPageState(lastPage, pageSize);
  }, [isLoading, hasLoaded, page, lastPage, pageSize]); // eslint-disable-line react-hooks/exhaustive-deps

  const buildFromUrl = () => {
    const p = new URLSearchParams();
    if (page > 1) p.set("page", String(page));
    if (pageSize !== 48) p.set("pageSize", String(pageSize));
    const qs = p.toString();
    return qs ? `/watched?${qs}` : "/watched";
  };

  const paginated = useMemo(() => filtered.slice((page - 1) * pageSize, page * pageSize), [filtered, page, pageSize]);
  // Select mode (library-bulk-actions): the selection is this page's cards,
  // cleared by any change of search, filters, sort or page.
  const select = useSelectMode(paginated, [search, sortKey, typeFilter, page, pageSize].join("|"));
  const movies = watchedList.filter((w) => w.type === "movie");
  const tvShows = watchedList.filter((w) => w.type === "tv");

  const handleExport = () => {
    const rows = watchedList.map((i) => ({
      title: i.title,
      type: i.type,
      tmdb_id: i.id,
      vote_average: i.voteAverage,
      watched_at: i.watchedAt,
      watched_tz: i.watchedTz ?? "",
      // After the original columns, so older readers of this file still work.
      runtime_minutes: i.runtimeMinutes ?? "",
      platform: i.platform ?? "",
      poster_path: i.posterPath ?? "",
    }));
    downloadCSV(rows, "watched.csv");
  };

  return (
    <motion.div
      variants={pageVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      transition={{ duration: 0.2 }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8, flexWrap: "wrap" }}>
        <EyeFilled style={{ color: WATCHED_GREEN, fontSize: 24 }} />
        <Typography.Title level={2} style={{ margin: 0, flex: 1 }}>
          Watched ({watchedList.length})
        </Typography.Title>
        {watchedList.length > 0 && (
          <Space wrap>
            <Button icon={<DownloadOutlined />} onClick={handleExport} size="small">
              Export CSV
            </Button>
            {/* Every title the current filters and sort select, across all pages (list-tools). */}
            <Button
              icon={<UnorderedListOutlined />}
              onClick={() => setSaveListOpen(true)}
              size="small"
              disabled={filtered.length === 0}
            >
              Save as list
            </Button>
            {!select.active && <SelectButton onClick={select.start} disabled={filtered.length === 0} />}
            <Popconfirm
              title="Clear all watched?"
              description="This will permanently remove all watched entries."
              onConfirm={async () => {
                setClearing(true);
                try {
                  await clearAllWatched();
                  showSuccess("Cleared all watched entries.");
                } catch (err) {
                  showError(getApiError(err, "Failed to clear watched list."));
                } finally {
                  setClearing(false);
                }
              }}
              okText="Clear All"
              okButtonProps={{ danger: true }}
              cancelText="Cancel"
            >
              <Button danger icon={<ClearOutlined />} loading={clearing}>
                Clear All
              </Button>
            </Popconfirm>
          </Space>
        )}
      </div>

      {watchedList.length > 0 && (
        <Space size={16} style={{ marginBottom: 16 }}>
          <Tag color="blue">{movies.length} movie{movies.length !== 1 ? "s" : ""}</Tag>
          <Tag color="purple">{tvShows.length} TV show{tvShows.length !== 1 ? "s" : ""}</Tag>
        </Space>
      )}

      {/* did-not-finish: the shelf of titles started and abandoned, kept apart from this history. */}
      {shelf && (
        <Typography.Paragraph style={{ marginBottom: 12 }}>
          <Link to="/watched/didnt-finish">
            {abandonedCount === undefined ? "Didn't finish" : `Didn't finish (${abandonedCount})`}
          </Link>
        </Typography.Paragraph>
      )}

      <RateQueuePrompt minCount={1} variant="watched" />

      {watchedList.length > 0 && (
        <FilterBar
          search={{
            value: search,
            onChange: (v) => { setSearch(v); setPageState(1, pageSize); },
            id: "watched-search",
            placeholder: "Search title…",
          }}
          sort={{
            value: sortKey,
            onChange: (v) => { setSortKey(v); setPageState(1, pageSize); },
            maxWidth: 180,
            options: [
              { label: "Watched (newest)", value: "watched-desc" },
              { label: "Title A–Z", value: "title-asc" },
              { label: "TMDB Rating ↓", value: "tmdb-desc" },
              { label: "My Rating ↓", value: "my-rating-desc" },
            ],
          }}
          typeFilter={{ value: typeFilter, onChange: (v) => { setTypeFilter(v); setPageState(1, pageSize); } }}
          extra={<InfoTooltip title="TMDB Rating is the public community score; My Rating is your personal rating." />}
          showClear={!isDefault}
          onClear={() => {
            resetFilters();
            setPageState(1, pageSize);
          }}
        />
      )}

      {watchedList.length === 0 && isLoading ? (
        <SkeletonCard count={12} />
      ) : watchedList.length === 0 && loadError ? (
        <LoadError title="Couldn't load your watched history" onRetry={() => { reload().catch(() => {}); }} />
      ) : watchedList.length === 0 ? (
        <Empty
          image={<EyeOutlined style={{ fontSize: 48, color: WATCHED_GREEN }} />}
          description="Nothing marked as watched yet. Browse movies and TV shows and click the eye icon."
          style={{ padding: "60px 0" }}
        >
          <Button type="primary" onClick={() => navigate("/movies")}>Browse Movies</Button>
        </Empty>
      ) : filtered.length === 0 ? (
        <Empty
          description={search.trim() ? `No results for "${search}"` : "No items match your filters."}
          style={{ padding: "40px 0" }}
        />
      ) : (
        <>
          {select.active && (
            <LibrarySelectTools
              select={select}
              pageCount={paginated.length}
              collection="watched history"
              onRemove={removeMany}
            />
          )}
          <MediaGrid
            items={paginated}
            keyFn={(item) => `${item.type}-${item.id}`}
            renderCard={(item) => {
              const label = mediaLabel(item.title, item.id);
              return (
                <LibraryItemCard
                  posterPath={item.posterPath}
                  title={label}
                  to={`/${item.type}/${item.id}`}
                  selectable={select.active}
                  selected={select.active && select.isSelected(item)}
                  onSelect={(shift) => select.selection.toggle(titleKey(item.id, item.type), { shift })}
                  onOpen={() =>
                    navigate(item.type === "movie" ? `/movie/${item.id}` : `/tv/${item.id}`, { state: { from: buildFromUrl() } })
                  }
                  tags={
                    <>
                      <Tag color={item.type === "movie" ? "blue" : "purple"} style={{ margin: 0 }}>
                        {item.type === "movie" ? "Movie" : "TV"}
                      </Tag>
                      {item.voteAverage != null && (
                        <Tag color="gold" style={{ margin: 0 }}><StarFilled /> {item.voteAverage.toFixed(1)}</Tag>
                      )}
                    </>
                  }
                  actionButtons={
                    <ConfirmIconButton
                      title="Mark as unwatched?"
                      onConfirm={async () => {
                        try {
                          await removeFromWatched(item.id, item.type);
                          showSuccess("Marked as unwatched");
                        } catch (err) {
                          showError(getApiError(err, "Failed to mark as unwatched."));
                        }
                      }}
                      okText="Mark Unwatched"
                      tooltip="Mark unwatched"
                      icon={<EyeFilled />}
                      style={{ color: WATCHED_GREEN }}
                      ariaLabel={`Mark as unwatched: ${label}`}
                    />
                  }
                  footer={
                    <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.caption, display: "block", marginTop: 6 }}>
                      {formatWatchedDate(item.watchedAt, item.watchedTz)}
                    </Typography.Text>
                  }
                />
              );
            }}
          />

          {filtered.length > pageSize && (
            <div style={{ display: "flex", justifyContent: "center", marginTop: 32 }}>
              <Pagination
                current={page}
                pageSize={pageSize}
                total={filtered.length}
                showSizeChanger
                pageSizeOptions={[...PAGE_SIZES]}
                onChange={(p, ps) => {
                  setPageState(ps !== pageSize ? 1 : p, ps);
                  window.scrollTo({ top: 0, behavior: scrollBehavior });
                }}
                showTotal={(total) => `${total} titles`}
              />
            </div>
          )}
        </>
      )}
      {/* Mounted only while open: it reads the lists context. */}
      {saveListOpen && (
        <SaveAsListDialog
          open
          onClose={() => setSaveListOpen(false)}
          heading="Save as list"
          defaultName=""
          titles={filtered}
        />
      )}
    </motion.div>
  );
}

export default WatchedPage;
