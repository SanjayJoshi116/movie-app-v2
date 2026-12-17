import { useState, useMemo, useContext } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AbandonedContext } from "../context/AbandonedContext";
import { RatingsContext } from "../context/RatingsContext";
import { motion } from "framer-motion";
import {
  Button, Tag, Typography, Empty, Space, Popconfirm, Pagination, Dropdown, Tooltip,
} from "antd";
import {
  StarFilled, EyeFilled, EyeOutlined, ClearOutlined, DownloadOutlined, UnorderedListOutlined,
  UploadOutlined, ImportOutlined, CloudDownloadOutlined, HistoryOutlined, RedoOutlined,
} from "@ant-design/icons";
import { useAppContext } from "../context/useAppContext";
import { useWatchedContext } from "../context/WatchedContext";
import { useRewatches } from "../context/RewatchesContext";
import { getRewatches } from "../api/userApi";
import { bulkRewatchLossText, rewatchLossText, useRewatchLoss } from "../hooks/useRewatchLoss";
import { useToast } from "../hooks/useToast";
import { downloadCSV } from "../utils/export";
import { downloadLetterboxd, hasLetterboxdRows } from "../utils/letterboxdExport";
import { getApiError } from "../utils/apiError";
import { mediaLabel } from "../utils/mediaLabel";
import { formatWatchedDate } from "../utils/formatDate";
import { InfoTooltip } from "../components/InfoTooltip";
import LibraryItemCard from "../components/LibraryItemCard";
import SkeletonCard from "../components/SkeletonCard";
import { LoadError } from "../components/LoadError";
import { RateQueuePrompt } from "../components/RateQueuePrompt";
import { LogRewatchDialog } from "../components/LogRewatchDialog";
import { ViewingsDialog } from "../components/ViewingsDialog";
import { RewatchesLoadError } from "../components/RewatchControls";
import { StartEmpty } from "../components/StartEmpty";
import CSVUploadModal from "../components/CSVUploadModal";
import ImdbImportModal from "../components/ImdbImportModal";
import TmdbImportModal from "../components/TmdbImportModal";
import { useTmdbConnected } from "../hooks/useTmdbConnected";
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
import { PAGE_SIZES, useLibraryPagination } from "../hooks/useLibraryPagination";
import { usePageTitle } from "../hooks/usePageTitle";
import { useScrollBehavior } from "../hooks/useScrollBehavior";


const SORT_FNS: Record<string, (a: WatchedEntry, b: WatchedEntry) => number> = {
  "watched-desc": (a, b) => (b.watchedAt ?? "").localeCompare(a.watchedAt ?? ""),
  "title-asc": (a, b) => a.title.localeCompare(b.title),
  "tmdb-desc": (a, b) => (b.voteAverage ?? 0) - (a.voteAverage ?? 0),
};

function WatchedPage() {
  const scrollBehavior = useScrollBehavior();
  usePageTitle("Watched");
  const navigate = useNavigate();
  const { watchedList, removeFromWatched, clearAllWatched, getRating, allRatings } = useAppContext();
  const { isLoading, hasLoaded, error: loadError, reload, removeMany } = useWatchedContext();
  // rewatches: the counts on the cards, loaded once there's something to count.
  const rewatches = useRewatches(watchedList.length > 0);
  const askRewatchLoss = useRewatchLoss();
  const [rewatching, setRewatching] = useState<{ dialog: "log" | "viewings"; watch: WatchedEntry } | null>(null);
  // The count only once ratings have loaded, as with the shelf below.
  const ratingsLoaded = useContext(RatingsContext)?.hasLoaded ?? false;
  const { showSuccess, showError } = useToast();
  const [clearing, setClearing] = useState(false);
  const [saveListOpen, setSaveListOpen] = useState(false);
  const [importOpen, setImportOpen] = useState<"csv" | "imdb" | "tmdb" | null>(null);
  // Asked only while the history is loaded and empty (teaching-empty-states).
  const tmdbConnected = useTmdbConnected(hasLoaded && watchedList.length === 0);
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

  // ?page/?pageSize (useLibraryPagination). A failed reload that kept the
  // list still clamps (hasLoaded stays true).
  const { page, pageSize, paginated, resetPage, changePage, fromUrl } =
    useLibraryPagination(filtered, { ready: !isLoading && hasLoaded, basePath: "/watched" });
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

  // letterboxd-export: watched movies, plus movies rated but not watched.
  const canExportLetterboxd = useMemo(() => hasLetterboxdRows(watchedList, allRatings), [watchedList, allRatings]);

  const exportLetterboxd = async () => {
    try {
      // Never a file that silently leaves the rewatches out.
      downloadLetterboxd(watchedList, allRatings, rewatches.hasLoaded ? rewatches.rewatches : await getRewatches());
    } catch (err) {
      showError(getApiError(err, "Couldn't load your rewatches, so nothing was exported. Try again."));
    }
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
            <Dropdown
              trigger={["click"]}
              menu={{
                items: [
                  { key: "csv", label: "CSV (this app)" },
                  { key: "letterboxd", label: "Letterboxd (movies)", disabled: !canExportLetterboxd },
                ],
                onClick: ({ key }) => {
                  if (key === "csv") handleExport();
                  else void exportLetterboxd();
                },
              }}
            >
              <Button icon={<DownloadOutlined />} size="small">
                Export
              </Button>
            </Dropdown>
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
              description="This will permanently remove all watched entries and their rewatches."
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
      {/* ratings-page: every rating, watched or not. */}
      <Space size={16} wrap style={{ marginBottom: 12 }}>
        <Link to="/watched/ratings">
          {ratingsLoaded ? `Ratings (${Object.keys(allRatings).length})` : "Ratings"}
        </Link>
        {shelf && (
          <Link to="/watched/didnt-finish">
            {abandonedCount === undefined ? "Didn't finish" : `Didn't finish (${abandonedCount})`}
          </Link>
        )}
        <RewatchesLoadError />
      </Space>

      <RateQueuePrompt minCount={1} variant="watched" />

      {watchedList.length > 0 && (
        <FilterBar
          search={{
            value: search,
            onChange: (v) => { setSearch(v); resetPage(); },
            id: "watched-search",
            placeholder: "Search title…",
          }}
          sort={{
            value: sortKey,
            onChange: (v) => { setSortKey(v); resetPage(); },
            maxWidth: 180,
            options: [
              { label: "Watched (newest)", value: "watched-desc" },
              { label: "Title A–Z", value: "title-asc" },
              { label: "TMDB Rating ↓", value: "tmdb-desc" },
              { label: "My Rating ↓", value: "my-rating-desc" },
            ],
          }}
          typeFilter={{ value: typeFilter, onChange: (v) => { setTypeFilter(v); resetPage(); } }}
          extra={<InfoTooltip title="TMDB Rating is the public community score; My Rating is your personal rating." />}
          showClear={!isDefault}
          onClear={() => {
            resetFilters();
            resetPage();
          }}
        />
      )}

      {watchedList.length === 0 && isLoading ? (
        <SkeletonCard count={12} />
      ) : watchedList.length === 0 && loadError ? (
        <LoadError title="Couldn't load your watched history" onRetry={() => { reload().catch(() => {}); }} />
      ) : watchedList.length === 0 ? (
        <StartEmpty
          icon={<EyeOutlined style={{ fontSize: 48, color: WATCHED_GREEN }} />}
          description="Nothing marked as watched yet. Mark titles as you browse, or bring your history with you."
          actions={[
            { key: "browse", label: "Browse movies", href: "/movies" },
            { key: "csv", label: "Import from CSV", icon: <UploadOutlined />, onClick: () => setImportOpen("csv") },
            { key: "imdb", label: "Import from IMDb", icon: <ImportOutlined />, onClick: () => setImportOpen("imdb") },
            ...(tmdbConnected
              ? [{ key: "tmdb", label: "Import from TMDB", icon: <CloudDownloadOutlined />, onClick: () => setImportOpen("tmdb") }]
              : []),
          ]}
        />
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
              removeWarning={bulkRewatchLossText(rewatches.hasLoaded
                ? select.selectedItems.reduce((sum, w) => sum + rewatches.rewatchesOf(w.id, w.type).length, 0)
                : undefined)}
            />
          )}
          <MediaGrid
            items={paginated}
            keyFn={(item) => `${item.type}-${item.id}`}
            renderCard={(item) => {
              const label = mediaLabel(item.title, item.id);
              const rewatchCount = rewatches.rewatchesOf(item.id, item.type).length;
              return (
                <LibraryItemCard
                  posterPath={item.posterPath}
                  title={label}
                  to={`/${item.type}/${item.id}`}
                  selectable={select.active}
                  selected={select.active && select.isSelected(item)}
                  onSelect={(shift) => select.selection.toggle(titleKey(item.id, item.type), { shift })}
                  onOpen={() =>
                    navigate(item.type === "movie" ? `/movie/${item.id}` : `/tv/${item.id}`, { state: { from: fromUrl } })
                  }
                  tags={
                    <>
                      <Tag color={item.type === "movie" ? "blue" : "purple"} style={{ margin: 0 }}>
                        {item.type === "movie" ? "Movie" : "TV"}
                      </Tag>
                      {item.voteAverage != null && (
                        <Tag color="gold" style={{ margin: 0 }}><StarFilled /> {item.voteAverage.toFixed(1)}</Tag>
                      )}
                      {rewatchCount > 0 && (
                        <Tag color="green" style={{ margin: 0 }}>
                          <span aria-hidden>{rewatchCount + 1}×</span>
                          <span className="visually-hidden">Watched {rewatchCount + 1} times</span>
                        </Tag>
                      )}
                    </>
                  }
                  actionButtons={
                    <>
                      <Tooltip title="Log a rewatch">
                        <Button
                          type="text"
                          size="small"
                          icon={<RedoOutlined />}
                          onClick={() => setRewatching({ dialog: "log", watch: item })}
                          aria-label={`Log a rewatch: ${label}`}
                        />
                      </Tooltip>
                      {rewatchCount > 0 && (
                        <Tooltip title="Viewings">
                          <Button
                            type="text"
                            size="small"
                            icon={<HistoryOutlined />}
                            onClick={() => setRewatching({ dialog: "viewings", watch: item })}
                            aria-label={`Viewings: ${label}`}
                          />
                        </Tooltip>
                      )}
                      <ConfirmIconButton
                        title={rewatchCount > 0 ? `Mark as unwatched? ${rewatchLossText(rewatchCount)}.` : "Mark as unwatched?"}
                        onConfirm={async () => {
                          // Before the rewatches loaded, this confirm couldn't name them: ask with the count.
                          if (!rewatches.hasLoaded && await askRewatchLoss(item.id, item.type, label) === "stop") return;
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
                    </>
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
                  changePage(p, ps);
                  window.scrollTo({ top: 0, behavior: scrollBehavior });
                }}
                showTotal={(total) => `${total} titles`}
              />
            </div>
          )}
        </>
      )}
      {/* teaching-empty-states: the empty page's imports, mounted only while open. */}
      {importOpen === "csv" && <CSVUploadModal open onClose={() => setImportOpen(null)} />}
      {importOpen === "imdb" && <ImdbImportModal open onClose={() => setImportOpen(null)} />}
      {importOpen === "tmdb" && <TmdbImportModal open onClose={() => setImportOpen(null)} />}
      {rewatching?.dialog === "log" && (
        <LogRewatchDialog mediaId={rewatching.watch.id} mediaType={rewatching.watch.type} onClose={() => setRewatching(null)} />
      )}
      {rewatching?.dialog === "viewings" && (
        <ViewingsDialog
          watch={rewatching.watch}
          label={mediaLabel(rewatching.watch.title, rewatching.watch.id)}
          onClose={() => setRewatching(null)}
        />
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
