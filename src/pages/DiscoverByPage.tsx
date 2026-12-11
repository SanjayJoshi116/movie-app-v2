import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { Button, Col, Empty, Row, Segmented, Select, Space, Typography } from "antd";
import { LeftOutlined, UnorderedListOutlined } from "@ant-design/icons";
import { discoverMovies, discoverTV, fetchCompany, fetchKeyword, filtersToTMDBParams } from "../api/tmdb";
import { usePaginatedFetch } from "../hooks/usePaginatedFetch";
import { useInfiniteScroll } from "../hooks/useInfiniteScroll";
import { useValidId } from "../hooks/useValidId";
import { usePageTitle, detailPageTitle, type DetailHeadings } from "../hooks/usePageTitle";
import MediaCard from "../components/MediaCard";
import SkeletonCard from "../components/SkeletonCard";
import { LoadError } from "../components/LoadError";
import { LoadMoreError } from "../components/LoadMoreError";
import { SaveAsListDialog } from "../components/lists/SaveAsListDialog";
import { CompanyFollowButton } from "../components/CompanyFollowButton";
import { toMediaSummary } from "../utils/mediaSummary";
import { pickKey } from "../utils/queryParams";
import { useUIContext } from "../context/UIContext";
import { pageableTotal } from "../utils/tmdbPages";
import { stashReturnState } from "../utils/browseReturnState";
import { isNotFound } from "../utils/settled";
import { isRecord } from "../utils/appended";
import { goBack } from "../utils/goBack";
import { mediaLabel } from "../utils/mediaLabel";
import { LOGO_URL, pageVariants } from "../constants/ui";
import { SORT_OPTIONS } from "../constants/discover";
import type { MediaType, SortOption, TMDBMovieSummary, TMDBTVSummary } from "../types";
import NotFoundPage from "./NotFoundPage";

type Kind = "company" | "keyword";

const MEDIA_TYPES = ["movie", "tv"] as const;
// The browse pages' sorts; their vote floors come from filtersToTMDBParams.
const SORT_KEYS = SORT_OPTIONS.map((s) => s.value);

const HEADINGS: Record<Kind, DetailHeadings> = {
  company: { generic: "Studio", notFound: "Studio Not Found", failed: "Couldn't load studio" },
  keyword: { generic: "Keyword", notFound: "Keyword Not Found", failed: "Couldn't load keyword" },
};

type Summary = (TMDBMovieSummary | TMDBTVSummary) & { id: number };

const summarize = (it: Summary, type: MediaType) => (type === "movie"
  ? toMediaSummary(it as TMDBMovieSummary, "movie")
  : toMediaSummary(it as TMDBTVSummary, "tv"));

/**
 * Every title from a production company or with a keyword
 * (company-keyword-pages): Movies / TV and the sort live in the address, the
 * grid loads more on scroll, and Back from a title restores the loaded pages
 * and scroll position like the browse pages.
 */
function DiscoverByPage({ kind }: { kind: Kind }) {
  const id = useValidId();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const mediaType: MediaType = pickKey(searchParams.get("type"), MEDIA_TYPES, "movie");
  const sort: SortOption = pickKey(searchParams.get("sort"), SORT_KEYS, "popularity.desc");
  // The one adult switch (FilterPanel), like every other discover grid.
  const { includeAdult } = useUIContext();

  const locationState = location.state as { scrollY?: number; loadedPages?: number; isReturn?: boolean; from?: unknown } | null;
  const isReturning = locationState?.isReturn ?? false;
  const savedScrollY = locationState?.scrollY ?? 0;
  const savedLoadedPages = locationState?.loadedPages ?? 1;
  const from = typeof locationState?.from === "string" ? locationState.from : null;

  // The name (and a company's logo); the grid doesn't wait for it.
  const [head, setHead] = useState<{ name: string; logoPath: string | null } | null>(null);
  const [headLoading, setHeadLoading] = useState(true);
  const [headError, setHeadError] = useState<"not-found" | "failed" | null>(null);
  const [headRetry, setHeadRetry] = useState(0);
  const headRequest = useRef(0);
  const [saveOpen, setSaveOpen] = useState(false);

  usePageTitle(...detailPageTitle({ validId: id !== null, loading: headLoading, error: headError, name: head?.name }, HEADINGS[kind]));

  useEffect(() => {
    if (id === null) return;
    const mine = ++headRequest.current;
    setHeadLoading(true);
    setHeadError(null);
    (kind === "company" ? fetchCompany(id) : fetchKeyword(id))
      .then(({ data }) => {
        if (mine !== headRequest.current) return;
        if (!isRecord(data) || typeof data.name !== "string" || !data.name.trim()) {
          setHeadError("not-found");
          return;
        }
        const logo = (data as { logo_path?: unknown }).logo_path;
        setHead({ name: data.name.trim(), logoPath: typeof logo === "string" && logo ? logo : null });
      })
      .catch((err) => { if (mine === headRequest.current) setHeadError(isNotFound(err) ? "not-found" : "failed"); })
      .finally(() => { if (mine === headRequest.current) setHeadLoading(false); });
  }, [id, kind, headRetry]);

  // A new identity per id, kind, type and sort: usePaginatedFetch drops the old pages.
  const fetchPage = useCallback(async (page: number) => {
    if (id === null) return { results: [] as Summary[], totalPages: 0 };
    const params = {
      ...filtersToTMDBParams({ includeAdult }, sort, mediaType),
      [kind === "company" ? "with_companies" : "with_keywords"]: id,
      page,
    };
    const res = mediaType === "movie" ? await discoverMovies(params) : await discoverTV(params);
    return { results: res.data.results as Summary[], totalPages: pageableTotal(res.data.total_pages) };
  }, [id, kind, mediaType, sort, includeAdult]);

  const {
    items, currentPage, hasMore, loading, loadingMore, loadMore, error, retry, loadMoreError, retryLoadMore,
  } = usePaginatedFetch<Summary>({ fetchPage, restore: { isReturning, savedLoadedPages, savedScrollY } });
  const sentinelRef = useInfiniteScroll(loadMore, hasMore && !loading && !loadingMore && !loadMoreError);

  const setQuery = (next: { type?: MediaType; sort?: SortOption }) => {
    setSearchParams((prev) => {
      const q = new URLSearchParams(prev);
      const t = next.type ?? mediaType;
      const s = next.sort ?? sort;
      if (t === "movie") q.delete("type"); else q.set("type", t);
      if (s === "popularity.desc") q.delete("sort"); else q.set("sort", s);
      return q;
    }, { replace: true });
  };

  // Stable, so MediaCard's memo holds; reads the latest page count through a ref.
  const pageRef = useRef(currentPage);
  pageRef.current = currentPage;
  const openTitle = useCallback((titleId: number, type: MediaType) => {
    const restore = { scrollY: window.scrollY, loadedPages: pageRef.current, isReturn: true };
    // Lets browser Back (not just the in-app Back button) restore this page.
    stashReturnState(restore);
    navigate(`/${type}/${titleId}`, { state: { from: location.pathname + location.search, ...restore } });
  }, [navigate, location.pathname, location.search]);

  const listTitles = useMemo(() => items.map((it) => {
    const s = summarize(it, mediaType);
    return { id: s.id, type: mediaType, title: mediaLabel(s.title, s.id), posterPath: s.posterPath, voteAverage: s.voteAverage };
  }), [items, mediaType]);

  if (id === null) return <NotFoundPage />;

  const back = (
    <Button icon={<LeftOutlined />} onClick={() => goBack(navigate, { from, fallback: "/movies" })} style={{ marginBottom: 16 }}>
      Back
    </Button>
  );

  if (headError) {
    return (
      <div>
        {back}
        <LoadError
          notFound={headError === "not-found"}
          title={headError === "not-found" ? HEADINGS[kind].notFound : HEADINGS[kind].failed}
          onRetry={headError === "not-found" ? undefined : () => setHeadRetry((n) => n + 1)}
        />
      </div>
    );
  }

  const name = head?.name ?? HEADINGS[kind].generic;

  return (
    <motion.div variants={pageVariants} initial="initial" animate="animate" exit="exit" transition={{ duration: 0.2 }}>
      {back}
      <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap", marginBottom: 16 }}>
        {head?.logoPath && (
          <img src={`${LOGO_URL}${head.logoPath}`} alt="" className="discover-logo" />
        )}
        <Typography.Title level={2} style={{ margin: 0 }}>{name}</Typography.Title>
        {/* follow-studios: only a company can be followed, once its name loaded. */}
        {kind === "company" && head && (
          <CompanyFollowButton companyId={id} name={head.name} logoPath={head.logoPath} />
        )}
      </div>

      <Space wrap style={{ marginBottom: 16 }}>
        <Segmented
          aria-label="Movies or TV"
          value={mediaType}
          onChange={(v) => setQuery({ type: v as MediaType })}
          options={[{ label: "Movies", value: "movie" }, { label: "TV", value: "tv" }]}
        />
        <Select
          id="discover-sort"
          aria-label="Sort"
          value={sort}
          onChange={(v) => setQuery({ sort: v })}
          options={[...SORT_OPTIONS]}
          style={{ width: "100%", minWidth: 180, maxWidth: 220 }}
        />
        <Button icon={<UnorderedListOutlined />} onClick={() => setSaveOpen(true)} disabled={listTitles.length === 0}>
          Save these results as a list
        </Button>
      </Space>

      {loading ? (
        <SkeletonCard count={18} />
      ) : error ? (
        <LoadError onRetry={retry} />
      ) : items.length === 0 ? (
        <Empty description={mediaType === "movie" ? "No movies found." : "No TV shows found."} style={{ padding: "40px 0" }} />
      ) : (
        <>
          <Row gutter={[16, 20]} role="region" aria-label={mediaType === "movie" ? "Movie results" : "TV results"}>
            {items.map((it) => (
              <Col key={it.id} xs={12} sm={8} md={6} lg={4}>
                <MediaCard {...summarize(it, mediaType)} onKnowMore={openTitle} />
              </Col>
            ))}
          </Row>
          {loadMoreError != null && !loadingMore && <LoadMoreError error={loadMoreError} onRetry={retryLoadMore} />}
          {loadingMore && <SkeletonCard count={6} />}
          <div ref={sentinelRef} style={{ height: 1 }} />
        </>
      )}

      {/* Mounted only while open: it reads the lists context. */}
      {saveOpen && (
        <SaveAsListDialog
          open
          onClose={() => setSaveOpen(false)}
          heading="Save these results as a list"
          defaultName={name}
          titles={listTitles}
        />
      )}
    </motion.div>
  );
}

export default DiscoverByPage;
