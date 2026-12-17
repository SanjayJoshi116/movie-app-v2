import { useState, useEffect, useRef, useMemo } from "react";
import { splitPinned } from "../utils/watchlistPins";
import { useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Button, Tag, Typography, Empty, Space, Popconfirm, Pagination, Select, Tooltip, theme } from "antd";
import {
  StarFilled, DeleteOutlined, EditOutlined, BookOutlined, DownloadOutlined, EyeOutlined, EyeFilled, UnorderedListOutlined,
  PushpinOutlined, PushpinFilled, UploadOutlined, ImportOutlined, CloudDownloadOutlined, GiftOutlined,
} from "@ant-design/icons";
import { useAppContext } from "../context/useAppContext";
import { useWatchlistContext } from "../context/WatchlistContext";
import { useWatchedContext } from "../context/WatchedContext";
import { useToast } from "../hooks/useToast";
import { useUndoableRemoval } from "../hooks/useUndoableRemoval";
import { useRateTitle } from "../hooks/useRateTitle";
import { stashReturnState } from "../utils/browseReturnState";
import { RatingModal } from "../components/watchlist/RatingModal";
import { StartEmpty } from "../components/StartEmpty";
import ImdbImportModal from "../components/ImdbImportModal";
import TmdbImportModal from "../components/TmdbImportModal";
import CSVImportAllModal from "../components/lists/CSVImportAllModal";
import { useTmdbConnected } from "../hooks/useTmdbConnected";
import { MarkWatchedModal } from "../components/MarkWatchedModal";
import { NoteButton, NoteDialog } from "../components/NoteDialog";
import LibraryItemCard from "../components/LibraryItemCard";
import SkeletonCard from "../components/SkeletonCard";
import { LoadError } from "../components/LoadError";
import MediaGrid from "../components/MediaGrid";
import { ConfirmIconButton } from "../components/ConfirmIconButton";
import FilterBar from "../components/FilterBar";
import { mediaTypeOf, titleAndNote, useLibraryFilters } from "../hooks/useLibraryFilters";
import { SaveAsListDialog } from "../components/lists/SaveAsListDialog";
import { LibrarySelectTools, SelectButton } from "../components/LibrarySelectTools";
import { useSelectMode } from "../hooks/useSelection";
import { TonightFilterControls } from "../components/watchlist/TonightFilterControls";
import { useTonightFilters } from "../hooks/useTonightFilters";
import { plural } from "../utils/plural";
import { titleKey } from "../utils/titleKey";
import { downloadCSV } from "../utils/export";
import { getApiError } from "../utils/apiError";
import { mediaLabel } from "../utils/mediaLabel";
import { pageVariants, WATCHED_GREEN } from "../constants/ui";
import { useActionIconColor } from "../hooks/useActionIconColor";
import { FONT_SIZE } from "../constants/typography";
import type { MediaType, WatchlistEntry } from "../types";
import { usePageTitle } from "../hooks/usePageTitle";
import { useScrollBehavior } from "../hooks/useScrollBehavior";
import { pickKey } from "../utils/queryParams";
import { PAGE_SIZES, useLibraryPagination } from "../hooks/useLibraryPagination";

const SS_WATCHED_FILTER = "watchlist_watched_filter";

const WATCHED_FILTERS = ["all", "watched", "unwatched"] as const;
type WatchedFilter = (typeof WATCHED_FILTERS)[number];


const SORT_FNS: Record<string, (a: WatchlistEntry, b: WatchlistEntry) => number> = {
  "added-desc": (a, b) => (b.addedAt ?? "").localeCompare(a.addedAt ?? ""),
  "added-asc": (a, b) => (a.addedAt ?? "").localeCompare(b.addedAt ?? ""),
  "title-asc": (a, b) => a.title.localeCompare(b.title),
  "rating-desc": (a, b) => (b.voteAverage ?? 0) - (a.voteAverage ?? 0),
};

interface RatingTarget {
  id: number;
  type: MediaType;
  title: string;
}

interface PendingWatch {
  id: number;
  type: MediaType;
  title: string;
  posterPath: string | null;
  voteAverage: number;
}

function WatchlistPage() {
  const scrollBehavior = useScrollBehavior();
  usePageTitle("Watchlist");
  const { token } = theme.useToken();
  const navigate = useNavigate();
  const {
    watchlist, removeFromWatchlist, clearAllWatchlist, getRating, isWatched,
  } = useAppContext();
  const idleIconColor = useActionIconColor();
  const { isLoading, hasLoaded, error: loadError, reload, removeMany, setPinned, setNote } = useWatchlistContext();
  const {
    hasLoaded: watchedLoaded, isLoading: watchedLoading, error: watchedError, reload: reloadWatched,
    // Explicit add/remove, never toggle: a stale render can't run the opposite.
    add: addWatched, watchedList,
  } = useWatchedContext();
  const { unwatch } = useUndoableRemoval();
  const { showSuccess, showError } = useToast();
  const rateTitle = useRateTitle();
  const [ratingTarget, setRatingTarget] = useState<RatingTarget | null>(null);
  const [pendingWatch, setPendingWatch] = useState<PendingWatch | null>(null);
  // item-notes: the title whose note dialog is open; its note is read live.
  const [noteTarget, setNoteTarget] = useState<{ id: number; type: MediaType; label: string } | null>(null);
  const [saveListOpen, setSaveListOpen] = useState(false);
  const [importOpen, setImportOpen] = useState<"imdb" | "tmdb" | "backup" | null>(null);
  // Asked only while the watchlist is loaded and empty (teaching-empty-states).
  const tmdbConnected = useTmdbConnected(hasLoaded && watchlist.length === 0);
  const [watchedFilter, setWatchedFilter] = useState<WatchedFilter>(() => pickKey(sessionStorage.getItem(SS_WATCHED_FILTER), WATCHED_FILTERS, "all"));
  // tonight-filters: length, genre and "On my services". Only unwatched titles
  // are judged, so while one is on the watched filter reads "Unwatched".
  // Keyed on watchedList too: isWatched is stable (it reads a ref).
  const unwatched = useMemo(
    () => watchlist.filter((i) => !isWatched(i.id, i.type)),
    [watchlist, isWatched, watchedList], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const unwatchedKeys = useMemo(() => unwatched.map((i) => titleKey(i.id, i.type)), [unwatched]);
  const tonight = useTonightFilters(unwatchedKeys);
  const { active: tonightActive, verdict } = tonight;
  const shownWatchedFilter: WatchedFilter = tonightActive ? "unwatched" : watchedFilter;
  const didRestoreScroll = useRef(false);

  // Restore the scroll position only on a return from a title this list
  // opened: the detail page's in-app Back and (via stashReturnState) the
  // browser's Back both arrive with `isReturn`. Any other visit starts at the
  // top. (useNavigationType can't tell: App passes `location` to <Routes>,
  // which reports every in-route navigation as POP.)
  const location = useLocation();
  useEffect(() => {
    const state = location.state as { isReturn?: boolean; scrollY?: number } | null;
    // Not over a skeleton: there is nothing to scroll to yet.
    if (tonight.state !== "ready" || didRestoreScroll.current || !state?.isReturn || !state.scrollY) return;
    didRestoreScroll.current = true;
    const y = state.scrollY;
    requestAnimationFrame(() => {
      window.scrollTo({ top: y, behavior: "instant" });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tonight.state]);

  useEffect(() => { sessionStorage.setItem(SS_WATCHED_FILTER, watchedFilter); }, [watchedFilter]);

  // Memoized, so the filter-and-sort pipeline doesn't rerun on every render.
  // Keyed on watchedList too: isWatched is stable (it reads a ref), so without
  // it a title marked watched would stay under "Unwatched".
  const extraFilter = useMemo(
    () => shownWatchedFilter === "all"
      ? undefined
      : (i: WatchlistEntry) => isWatched(i.id, i.type) === (shownWatchedFilter === "watched"),
    [shownWatchedFilter, isWatched, watchedList], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const { search, setSearch, sortKey, setSortKey, typeFilter, setTypeFilter, filtered: candidates, isDefault, resetFilters } =
    useLibraryFilters<WatchlistEntry>({
      keyPrefix: "watchlist",
      items: watchlist,
      sortFns: SORT_FNS,
      defaultSort: "added-desc",
      getType: mediaTypeOf,
      getSearchText: titleAndNote,
      extraFilter,
    });

  // A title the length, genre or service filter can't judge is left out, and counted.
  const { filtered, unjudged } = useMemo(() => {
    if (!tonightActive) return { filtered: candidates, unjudged: 0 };
    const verdicts = candidates.map(verdict);
    return {
      filtered: candidates.filter((_, i) => verdicts[i] === "pass"),
      unjudged: verdicts.filter((v) => v === "unknown").length,
    };
  }, [candidates, tonightActive, verdict]);
  const { genresOf } = tonight;
  const genres = useMemo(() => genresOf(unwatched), [genresOf, unwatched]);

  // watchlist-pins: pinned titles that pass the filters go in the band above,
  // newest pin first whatever the sort; the grid and its pages hold the rest.
  const { pinned, rest } = useMemo(() => splitPinned(filtered), [filtered]);
  // Save as list keeps the order the page shows: the pinned band, then the grid.
  const shownOrder = useMemo(() => [...pinned, ...rest], [pinned, rest]);
  const filterReady = shownWatchedFilter === "all" || watchedLoaded;
  const filterSettled = (shownWatchedFilter === "all" || (watchedLoaded && !watchedLoading))
    && (!tonightActive || (tonight.state === "ready" && !tonight.checking));
  // The page clamp waits, with the watched filter on, for the watched history
  // it reads to load and settle (an import may be adding the titles it needs),
  // and with a length, genre or service filter for every title to be looked up.
  const { page, pageSize, paginated, resetPage, changePage, fromUrl } = useLibraryPagination(
    rest, { ready: !isLoading && hasLoaded && filterSettled, basePath: "/watchlist" },
  );
  // Select mode (library-bulk-actions): the selection is this page's cards,
  // cleared by any change of search, filters, sort or page.
  const select = useSelectMode(
    paginated, [search, sortKey, typeFilter, shownWatchedFilter, tonight.length, tonight.genre, tonight.onServices, page, pageSize].join("|"),
  );

  const openTitle = (item: WatchlistEntry) => {
    const scrollY = window.scrollY;
    stashReturnState({ scrollY, isReturn: true });
    navigate(item.type === "movie" ? `/movie/${item.id}` : `/tv/${item.id}`, { state: { from: fromUrl, scrollY } });
  };

  // Surprise me: one of the unwatched titles that pass, on every page of the list.
  const surprises = useMemo(
    () => (watchedLoaded && tonight.state === "ready" ? filtered.filter((i) => !isWatched(i.id, i.type)) : []),
    [filtered, watchedLoaded, tonight.state, isWatched, watchedList], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const handleExport = () => {
    const rows = watchlist.map((i) => ({
      title: i.title,
      type: i.type,
      tmdb_id: i.id,
      vote_average: i.voteAverage,
      added_at: i.addedAt,
      pinned_at: i.pinnedAt ?? "",
      watched: isWatched(i.id, i.type),
      note: i.note ?? "",
    }));
    downloadCSV(rows, "watchlist.csv");
  };

  const renderCard = (item: WatchlistEntry, selectable: boolean) => {
    const rating = getRating(item.id, item.type);
    const watched = isWatched(item.id, item.type);
    // Shown and sent: the single-item endpoints refuse the blank
    // title a bulk import can store.
    const label = mediaLabel(item.title, item.id);
    const length = tonight.lengthOf(item);
    return (
      <LibraryItemCard
        posterPath={item.posterPath}
        title={label}
        to={`/${item.type}/${item.id}`}
        selectable={selectable}
        selected={selectable && select.isSelected(item)}
        onSelect={(shift) => select.selection.toggle(titleKey(item.id, item.type), { shift })}
        onOpen={() => openTitle(item)}
        note={item.note}
        tags={
          <>
            <Tag color={item.type === "movie" ? "blue" : "purple"} style={{ margin: 0 }}>
              {item.type === "movie" ? "Movie" : "TV"}
            </Tag>
            {item.voteAverage != null && (
              <Tag color="gold" style={{ margin: 0 }}><StarFilled /> {item.voteAverage.toFixed(1)}</Tag>
            )}
            {length && <Tag style={{ margin: 0, whiteSpace: "normal" }}>{length}</Tag>}
            {rating && <Tag color="green" style={{ margin: 0 }}>My: {rating.userRating}/10</Tag>}
          </>
        }
        actionButtons={
          <>
            <Tooltip title={item.pinnedAt ? "Unpin" : "Pin to the top"}>
              <Button
                type="text"
                size="small"
                icon={item.pinnedAt ? <PushpinFilled /> : <PushpinOutlined />}
                style={item.pinnedAt ? undefined : { color: idleIconColor }}
                className={item.pinnedAt ? "accent-figure" : undefined}
                onClick={async (e) => {
                  e.stopPropagation();
                  const pin = !item.pinnedAt;
                  try {
                    await setPinned(item.id, item.type, pin);
                    showSuccess(pin ? "Pinned to the top" : "Unpinned");
                  } catch (err) {
                    showError(getApiError(err, pin ? "Failed to pin." : "Failed to unpin."));
                  }
                }}
                aria-label={`${item.pinnedAt ? "Unpin" : "Pin"}: ${label}`}
              />
            </Tooltip>
            <Tooltip title={watched ? "Mark unwatched" : "Mark watched"}>
              <Button
                type="text"
                size="small"
                icon={watched ? <EyeFilled /> : <EyeOutlined />}
                style={{ color: watched ? WATCHED_GREEN : idleIconColor }}
                onClick={async (e) => {
                  e.stopPropagation();
                  if (watched) {
                    await unwatch(item.id, item.type, label);
                  } else {
                    setPendingWatch({ id: item.id, type: item.type, title: label, posterPath: item.posterPath, voteAverage: item.voteAverage });
                  }
                }}
                aria-label={`${watched ? "Mark unwatched" : "Mark watched"}: ${label}`}
              />
            </Tooltip>
            <Tooltip title={rating ? "Edit rating" : "Rate"}>
              <Button
                type="text"
                size="small"
                icon={<EditOutlined />}
                onClick={(e) => {
                  e.stopPropagation();
                  setRatingTarget({ id: item.id, type: item.type, title: label });
                }}
                aria-label={`${rating ? "Edit rating" : "Rate"}: ${label}`}
              />
            </Tooltip>
            <NoteButton note={item.note} label={label} onClick={() => setNoteTarget({ id: item.id, type: item.type, label })} />
            <ConfirmIconButton
              title="Remove from watchlist?"
              onConfirm={async () => {
                try {
                  await removeFromWatchlist(item.id, item.type);
                  showSuccess("Removed from watchlist");
                } catch (err) {
                  showError(getApiError(err, "Failed to remove from watchlist."));
                }
              }}
              okText="Remove"
              tooltip="Remove"
              icon={<DeleteOutlined />}
              danger
              ariaLabel={`Remove from watchlist: ${label}`}
            />
          </>
        }
        footer={
          rating?.review && (
            <Typography.Paragraph ellipsis={{ rows: 2 }} style={{ fontSize: FONT_SIZE.caption, color: token.colorTextTertiary, marginTop: 6, marginBottom: 0 }}>
              "{rating.review}"
            </Typography.Paragraph>
          )
        }
      />
    );
  };

  return (
    <motion.div
      variants={pageVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      transition={{ duration: 0.2 }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16, flexWrap: "wrap" }}>
        <Typography.Title level={2} style={{ margin: 0, flex: 1 }}>
          My Watchlist ({watchlist.length})
        </Typography.Title>
        {watchlist.length > 0 && (
          <Space wrap>
            <Button
              icon={<GiftOutlined />}
              onClick={() => {
                const pick = surprises[Math.floor(Math.random() * surprises.length)];
                if (pick) openTitle(pick);
              }}
              size="small"
              disabled={surprises.length === 0}
            >
              Surprise me
            </Button>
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
              title="Clear entire watchlist?"
              description="This will permanently remove all items."
              onConfirm={async () => {
                try {
                  await clearAllWatchlist();
                  showSuccess("Watchlist cleared");
                } catch (err) {
                  showError(getApiError(err, "Failed to clear watchlist."));
                }
              }}
              okText="Clear All"
              okType="danger"
              cancelText="Cancel"
            >
              <Button danger icon={<DeleteOutlined />} size="small">
                Clear All
              </Button>
            </Popconfirm>
          </Space>
        )}
      </div>

      {watchlist.length > 0 && (
        <FilterBar
          search={{ value: search, onChange: (v) => { setSearch(v); resetPage(); }, id: "watchlist-search", placeholder: "Search title…" }}
          sort={{
            value: sortKey,
            onChange: (v) => { setSortKey(v); resetPage(); },
            maxWidth: 170,
            options: [
              { label: "Added (newest)", value: "added-desc" },
              { label: "Added (oldest)", value: "added-asc" },
              { label: "Title A–Z", value: "title-asc" },
              { label: "TMDB Rating ↓", value: "rating-desc" },
            ],
          }}
          typeFilter={{ value: typeFilter, onChange: (v) => { setTypeFilter(v); resetPage(); } }}
          extra={
            <>
              <Select
                aria-label="Watched status"
                value={shownWatchedFilter}
                disabled={tonightActive}
                onChange={(v) => { setWatchedFilter(v); resetPage(); }}
                style={{ width: "100%", maxWidth: 150 }}
                options={[
                  { label: "All", value: "all" },
                  { label: "Watched", value: "watched" },
                  { label: "Unwatched", value: "unwatched" },
                ]}
              />
              <TonightFilterControls filters={tonight} genres={genres} onChange={resetPage} />
            </>
          }
          showClear={!isDefault || watchedFilter !== "all" || tonightActive}
          onClear={() => {
            resetFilters();
            tonight.reset();
            setWatchedFilter("all");
            resetPage();
          }}
        />
      )}

      {watchlist.length > 0 && tonightActive && filterReady && tonight.state === "ready" && unjudged > 0 && (
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
          <Typography.Text type="secondary" role="status">
            {tonight.checking
              ? `Still checking ${plural(unjudged, "title", "titles")}…`
              : `${plural(unjudged, "title", "titles")} couldn't be checked.`}
          </Typography.Text>
          {!tonight.checking && <Button size="small" onClick={tonight.check}>Try again</Button>}
        </div>
      )}

      {watchlist.length === 0 && isLoading ? (
        <SkeletonCard count={12} />
      ) : watchlist.length === 0 && loadError ? (
        <LoadError title="Couldn't load your watchlist" onRetry={() => { reload().catch(() => {}); }} />
      ) : watchlist.length === 0 ? (
        <StartEmpty
          icon={<BookOutlined className="accent-figure" style={{ fontSize: 48 }} />}
          description="Your watchlist is empty. Add titles as you browse, or bring a list with you."
          actions={[
            { key: "browse", label: "Browse popular", href: "/movies" },
            { key: "imdb", label: "Import from IMDb", icon: <ImportOutlined />, onClick: () => setImportOpen("imdb") },
            ...(tmdbConnected
              ? [{ key: "tmdb", label: "Import from TMDB", icon: <CloudDownloadOutlined />, onClick: () => setImportOpen("tmdb") }]
              : []),
            { key: "backup", label: "Restore a backup", icon: <UploadOutlined />, onClick: () => setImportOpen("backup") },
          ]}
        />
      ) : !filterReady && watchedError && !watchedLoading ? (
        // The Watched/Unwatched filter reads the watched history: without it,
        // a filtered grid (or "no items match") would be made up. Once it has
        // loaded, a failed reload keeps that history and the grid. A retry in
        // progress shows the skeleton below, so Retry can't be clicked again.
        <LoadError title="Couldn't load your watched history" onRetry={() => { reloadWatched().catch(() => {}); }} />
      ) : tonight.state === "failed" ? (
        <LoadError title="Couldn't check your watchlist" onRetry={tonight.retry} />
      ) : !filterReady || tonight.state === "loading" ? (
        <SkeletonCard count={12} />
      ) : filtered.length === 0 ? (
        <Empty
          description={
            tonightActive && tonight.checking ? "No title checked so far matches your filters."
              : search.trim() ? `No results for "${search}"` : "No items match your filters."
          }
          style={{ padding: "40px 0" }}
        />
      ) : (
        <>
          {select.active && (
            <LibrarySelectTools
              select={select}
              pageCount={paginated.length}
              collection="watchlist"
              onRemove={removeMany}
              canMarkWatched
            />
          )}
          {pinned.length > 0 && (
            <section aria-labelledby="watchlist-pinned-heading" style={{ marginBottom: 28 }}>
              <Typography.Title level={4} id="watchlist-pinned-heading" style={{ marginTop: 0 }}>
                <span aria-hidden="true"><PushpinFilled className="accent-figure" /></span> Pinned
              </Typography.Title>
              {/* Not selectable: select mode works on the grid's page below. */}
              <MediaGrid items={pinned} keyFn={(item) => `${item.type}-${item.id}`} renderCard={(item) => renderCard(item, false)} />
            </section>
          )}
          <MediaGrid
            items={paginated}
            keyFn={(item) => `${item.type}-${item.id}`}
            renderCard={(item) => renderCard(item, select.active)}
          />

          {rest.length > pageSize && (
            <div style={{ display: "flex", justifyContent: "center", marginTop: 32 }}>
              <Pagination
                current={page}
                pageSize={pageSize}
                total={rest.length}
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
      {importOpen === "imdb" && <ImdbImportModal open onClose={() => setImportOpen(null)} />}
      {importOpen === "tmdb" && <TmdbImportModal open onClose={() => setImportOpen(null)} />}
      {importOpen === "backup" && <CSVImportAllModal open onClose={() => setImportOpen(null)} />}
      <NoteDialog
        open={noteTarget !== null}
        label={noteTarget?.label ?? ""}
        note={(noteTarget && watchlist.find((i) => i.id === noteTarget.id && i.type === noteTarget.type)?.note) || ""}
        onSave={async (note) => { if (noteTarget) await setNote(noteTarget.id, noteTarget.type, note); }}
        onClose={() => setNoteTarget(null)}
      />
      {ratingTarget && (
        <RatingModal
          title={ratingTarget.title}
          existing={getRating(ratingTarget.id, ratingTarget.type)}
          onSave={(score, review) => rateTitle.save(ratingTarget, score, review)}
          onRemove={() => rateTitle.remove(ratingTarget)}
          onClose={() => setRatingTarget(null)}
        />
      )}

      <MarkWatchedModal
        open={pendingWatch !== null}
        mediaId={pendingWatch?.id ?? 0}
        mediaType={pendingWatch?.type ?? "movie"}
        onCancel={() => setPendingWatch(null)}
        onConfirm={async (details) => {
          const target = pendingWatch;
          if (!target) return;
          try {
            await addWatched({ ...target, ...details });
            showSuccess("Marked as watched");
          } catch (err) {
            showError(getApiError(err, "Failed to mark as watched."));
            throw err; // the dialog stays open with what was typed
          }
          setPendingWatch(null);
        }}
      />
      {/* Mounted only while open: it reads the lists context. */}
      {saveListOpen && (
        <SaveAsListDialog
          open
          onClose={() => setSaveListOpen(false)}
          heading="Save as list"
          defaultName=""
          titles={shownOrder}
        />
      )}
    </motion.div>
  );
}

export default WatchlistPage;
