import { useCallback, useContext, useMemo, useState } from "react";
import { LinkButton } from "../components/LinkButton";
import { formatUserScore } from "../utils/userScore";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Button, Empty, Pagination, Skeleton, Tag, Tooltip, Typography, theme } from "antd";
import { ArrowLeftOutlined, DeleteOutlined, EditOutlined, StarOutlined } from "@ant-design/icons";
import { useAppContext } from "../context/useAppContext";
import { useRatingsContext } from "../context/RatingsContext";
import { AbandonedContext } from "../context/AbandonedContext";
import { useToast } from "../hooks/useToast";
import { usePageTitle } from "../hooks/usePageTitle";
import { useScrollBehavior } from "../hooks/useScrollBehavior";
import { mediaTypeOf, useLibraryFilters } from "../hooks/useLibraryFilters";
import { PAGE_SIZES, useLibraryPagination } from "../hooks/useLibraryPagination";
import FilterBar from "../components/FilterBar";
import { LoadError } from "../components/LoadError";
import { ConfirmIconButton } from "../components/ConfirmIconButton";
import { RatingModal } from "../components/watchlist/RatingModal";
import { getApiError } from "../utils/apiError";
import { mediaLabel } from "../utils/mediaLabel";
import { formatDateInTz } from "../utils/formatDate";
import { countUnrated } from "../utils/ratingQueue";
import { titleKey } from "../utils/titleKey";
import { pageVariants } from "../constants/ui";
import { FONT_SIZE } from "../constants/typography";
import type { RatingEntry } from "../types";

const byRatedDesc = (a: RatingEntry, b: RatingEntry) => b.ratedAt.localeCompare(a.ratedAt);

const SORT_FNS: Record<string, (a: RatingEntry, b: RatingEntry) => number> = {
  "rated-desc": byRatedDesc,
  "rated-asc": (a, b) => a.ratedAt.localeCompare(b.ratedAt),
  "score-desc": (a, b) => b.userRating - a.userRating || byRatedDesc(a, b),
  "score-asc": (a, b) => a.userRating - b.userRating || byRatedDesc(a, b),
  "title-asc": (a, b) => a.title.localeCompare(b.title),
};

// Stable accessors (useLibraryFilters keys its memo on them).
const getSearchText = (r: RatingEntry) => [r.title, r.review];

/**
 * Every rating in one place (ratings-page), watched or not: search over titles
 * and reviews, edit and delete. No request of its own: ratings are loaded
 * app-wide, and TMDB's score comes from whichever library collection already
 * stores the title.
 */
function RatingsPage() {
  usePageTitle("Ratings");
  const { token } = theme.useToken();
  const scrollBehavior = useScrollBehavior();
  const { watchedList, watchlist, getRating, setRating, removeRating } = useAppContext();
  const { ratings, isLoading, hasLoaded, error, reload } = useRatingsContext();
  // Read directly: page tests render without the shelf's provider.
  const shelf = useContext(AbandonedContext);
  const { showSuccess, showError } = useToast();
  const [editing, setEditing] = useState<RatingEntry | null>(null);

  const items = useMemo(() => Object.values(ratings), [ratings]);

  // TMDB's score from what the library already holds (first positive wins).
  const tmdbScores = useMemo(() => {
    const scores = new Map<string, number>();
    const take = (rows: readonly { id: number; type: string; voteAverage: number }[]) => {
      for (const r of rows) {
        const k = titleKey(r.id, r.type);
        if (r.voteAverage > 0 && !scores.has(k)) scores.set(k, r.voteAverage);
      }
    };
    take(watchedList);
    take(watchlist);
    take(shelf?.abandoned ?? []);
    return scores;
  }, [watchedList, watchlist, shelf?.abandoned]);

  const { search, setSearch, sortKey, setSortKey, typeFilter, setTypeFilter, filtered, isDefault, resetFilters } =
    useLibraryFilters<RatingEntry>({
      keyPrefix: "ratings",
      items,
      sortFns: SORT_FNS,
      defaultSort: "rated-desc",
      getType: mediaTypeOf,
      getSearchText,
    });

  const { page, pageSize, paginated, resetPage, changePage, fromUrl } =
    useLibraryPagination(filtered, { ready: !isLoading && hasLoaded, basePath: "/watched/ratings" });

  const unrated = useMemo(
    () => countUnrated(watchedList, (id, type) => titleKey(id, type) in ratings),
    [watchedList, ratings],
  );

  // Rethrows, so RatingModal stays open on a failure; the row's button ignores it.
  const remove = useCallback(async (r: RatingEntry) => {
    try {
      await removeRating(r.id, r.type);
      showSuccess("Rating deleted");
    } catch (err) {
      showError(getApiError(err, "Failed to delete rating."));
      throw err;
    }
  }, [removeRating, showSuccess, showError]);

  const header = (
    <>
      <LinkButton to="/watched" type="link" icon={<ArrowLeftOutlined />} style={{ paddingLeft: 0 }}>
        Watched
      </LinkButton>
      <Typography.Title level={2} style={{ marginTop: 4 }}>
        {hasLoaded ? `Ratings (${items.length})` : "Ratings"}
      </Typography.Title>
    </>
  );

  let body: React.ReactNode;
  if (!hasLoaded && (isLoading || !error)) {
    body = <Skeleton active title={false} paragraph={{ rows: 8 }} />;
  } else if (!hasLoaded) {
    body = <LoadError title="Couldn't load your ratings" onRetry={() => { reload().catch(() => {}); }} />;
  } else if (items.length === 0) {
    body = (
      <Empty
        image={<StarOutlined style={{ fontSize: 48, color: token.colorTextTertiary }} />}
        description={unrated > 0 ? "You haven't rated anything yet." : "No ratings yet. Rate a few titles to get recommendations."}
        style={{ padding: "60px 0" }}
      >
        {unrated > 0 ? (
          <Link to="/watched/rate">Rate what you've watched ({unrated})</Link>
        ) : (
          <Link to="/welcome">Rate popular titles</Link>
        )}
      </Empty>
    );
  } else if (filtered.length === 0) {
    body = (
      <Empty
        description={search.trim() ? `No ratings match "${search.trim()}".` : "No ratings match your filters."}
        style={{ padding: "40px 0" }}
      />
    );
  } else {
    body = (
      <>
        <ul className="ratings-list" style={{ borderColor: token.colorBorderSecondary }}>
          {paginated.map((r) => {
            const label = mediaLabel(r.title, r.id);
            const tmdb = tmdbScores.get(titleKey(r.id, r.type));
            return (
              <li key={titleKey(r.id, r.type)} className="ratings-row" style={{ borderColor: token.colorBorderSecondary }}>
                <span className="ratings-score accent-figure" aria-label={`Your score ${formatUserScore(r.userRating)} of 10`}>
                  {formatUserScore(r.userRating)}
                </span>
                <div className="ratings-main">
                  <div className="ratings-title-line">
                    <Link to={`/${r.type}/${r.id}`} state={{ from: fromUrl }} className="ratings-title">
                      {label}
                    </Link>
                    <Tag color={r.type === "movie" ? "blue" : "purple"} style={{ margin: 0 }}>
                      {r.type === "movie" ? "Movie" : "TV"}
                    </Tag>
                  </div>
                  {r.review && (
                    <Typography.Text type="secondary" className="ratings-review">{r.review}</Typography.Text>
                  )}
                </div>
                <div className="ratings-meta" style={{ fontSize: FONT_SIZE.caption, color: token.colorTextSecondary }}>
                  <span>TMDB {tmdb !== undefined ? tmdb.toFixed(1) : "—"}</span>
                  <span>Rated {formatDateInTz(r.ratedAt)}</span>
                </div>
                <div className="ratings-actions">
                  <Tooltip title="Edit">
                    <Button type="text" icon={<EditOutlined />} aria-label={`Edit rating: ${label}`} onClick={() => setEditing(r)} />
                  </Tooltip>
                  <ConfirmIconButton
                    title="Delete this rating?"
                    okText="Delete"
                    tooltip="Delete"
                    icon={<DeleteOutlined />}
                    danger
                    ariaLabel={`Delete rating: ${label}`}
                    onConfirm={() => remove(r).catch(() => { /* reported by remove */ })}
                  />
                </div>
              </li>
            );
          })}
        </ul>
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
              showTotal={(total) => `${total} ratings`}
            />
          </div>
        )}
      </>
    );
  }

  return (
    <motion.div variants={pageVariants} initial="initial" animate="animate" exit="exit" transition={{ duration: 0.2 }}>
      {header}
      {items.length > 0 && (
        <FilterBar
          search={{
            value: search,
            onChange: (v) => { setSearch(v); resetPage(); },
            id: "ratings-search",
            placeholder: "Search titles and reviews…",
          }}
          sort={{
            value: sortKey,
            onChange: (v) => { setSortKey(v); resetPage(); },
            maxWidth: 190,
            options: [
              { label: "Rated (newest)", value: "rated-desc" },
              { label: "Rated (oldest)", value: "rated-asc" },
              { label: "My score ↓", value: "score-desc" },
              { label: "My score ↑", value: "score-asc" },
              { label: "Title A–Z", value: "title-asc" },
            ],
          }}
          typeFilter={{ value: typeFilter, onChange: (v) => { setTypeFilter(v); resetPage(); } }}
          showClear={!isDefault}
          onClear={() => { resetFilters(); resetPage(); }}
        />
      )}
      {body}
      {editing && (
        <RatingModal
          title={mediaLabel(editing.title, editing.id)}
          existing={getRating(editing.id, editing.type)}
          onSave={async (score, review) => {
            try {
              // The label, not a blank stored title: the endpoint refuses a blank one.
              await setRating(editing.id, editing.type, mediaLabel(editing.title, editing.id), score, review);
              showSuccess("Rating saved");
            } catch (err) {
              showError(getApiError(err, "Failed to save rating."));
              throw err;
            }
          }}
          onRemove={() => remove(editing)}
          onClose={() => setEditing(null)}
        />
      )}
    </motion.div>
  );
}

export default RatingsPage;
