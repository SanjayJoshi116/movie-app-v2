import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Button, Progress, Space, Spin, Typography } from "antd";
import { LeftOutlined, PlusOutlined, UnorderedListOutlined } from "@ant-design/icons";
import { fetchCollection } from "../api/tmdb";
import { bulkImport, currentSessionGeneration, isCurrentSession, SessionEndedError, sessionGuard } from "../api/userApi";
import { useAppContext } from "../context/useAppContext";
import { useWatchedContext } from "../context/WatchedContext";
import { useToast } from "../hooks/useToast";
import { useValidId } from "../hooks/useValidId";
import { usePageTitle, detailPageTitle, type DetailHeadings } from "../hooks/usePageTitle";
import { MediaCardGrid } from "../components/MediaCardGrid";
import { LoadError } from "../components/LoadError";
import { SaveAsListDialog } from "../components/lists/SaveAsListDialog";
import { collectionParts, isUpcomingPart, type CollectionPart } from "../utils/listTools";
import { isNotFound } from "../utils/settled";
import { isRecord } from "../utils/appended";
import { localISODate } from "../utils/formatDate";
import { getApiError } from "../utils/apiError";
import { notAddedParts } from "../utils/importSummary";
import { goBack } from "../utils/goBack";
import { BACKDROP_URL, pageVariants } from "../constants/ui";
import NotFoundPage from "./NotFoundPage";

const HEADINGS: DetailHeadings = {
  generic: "Collection",
  notFound: "Collection Not Found",
  failed: "Couldn't load collection",
};

interface Loaded {
  name: string;
  overview: string;
  backdropPath: string | null;
  parts: CollectionPart[];
}

/**
 * A TMDB movie collection (collection-pages): its movies in release order with
 * the user's progress, "Add unseen to watchlist" and "Save collection as list".
 * One request: `/collection/{id}` through `sharedGet` (proxy-cached).
 */
function CollectionPage() {
  const id = useValidId();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: unknown } | null)?.from;
  const { isInWatchlist, reloadWatchlist } = useAppContext();
  const { isWatched, hasLoaded: watchedLoaded, isLoading: watchedLoading } = useWatchedContext();
  // "Seen" and "unseen" need the watched history: before it has loaded (or
  // after its load failed) every part would read as unseen, and Add unseen
  // would put watched movies on the watchlist.
  const watchedReady = watchedLoaded && !watchedLoading;
  const { showSuccess, showError } = useToast();

  const [data, setData] = useState<Loaded | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<"not-found" | "failed" | null>(null);
  const [retry, setRetry] = useState(0);
  const [adding, setAdding] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const request = useRef(0);

  usePageTitle(...detailPageTitle({ validId: id !== null, loading, error, name: data?.name }, HEADINGS));

  useEffect(() => {
    if (id === null) return;
    const mine = ++request.current;
    setLoading(true);
    setError(null);
    fetchCollection(id)
      .then(({ data: body }) => {
        if (mine !== request.current) return;
        const parts = collectionParts(isRecord(body) ? body.parts : undefined);
        if (parts.length === 0 || !isRecord(body)) {
          setError("not-found");
          return;
        }
        setData({
          name: typeof body.name === "string" && body.name.trim() ? body.name.trim() : "Collection",
          overview: typeof body.overview === "string" ? body.overview : "",
          backdropPath: typeof body.backdrop_path === "string" && body.backdrop_path ? body.backdrop_path : null,
          parts,
        });
      })
      .catch((err) => {
        if (mine === request.current) setError(isNotFound(err) ? "not-found" : "failed");
      })
      .finally(() => {
        if (mine === request.current) setLoading(false);
      });
  }, [id, retry]);

  const today = localISODate(new Date());
  const released = useMemo(() => (data?.parts ?? []).filter((p) => !isUpcomingPart(p, today)), [data, today]);
  const seen = released.filter((p) => isWatched(p.title.id, "movie")).length;
  const unseen = released.filter((p) => !isWatched(p.title.id, "movie") && !isInWatchlist(p.title.id, "movie"));

  const addUnseen = async () => {
    if (adding || !watchedReady || unseen.length === 0) return;
    setAdding(true);
    const guard = sessionGuard();
    const gen = currentSessionGeneration();
    try {
      const result = await bulkImport("watchlist", unseen.map((p) => ({
        mediaId: p.title.id,
        mediaType: "movie" as const,
        title: p.title.title,
        posterPath: p.title.posterPath,
        voteAverage: p.title.voteAverage,
      })), { guard });
      if (!isCurrentSession(gen)) return;
      await reloadWatchlist().catch(() => { /* the watchlist page shows its own error */ });
      const already = result.skipped > 0 ? [`${result.skipped} already there`] : [];
      const notAdded = notAddedParts(result, "watchlist");
      const text = [`Added ${result.added} to your watchlist`, ...already, ...notAdded].join(", ");
      if (notAdded.length > 0) showError(text);
      else showSuccess(text);
    } catch (err) {
      if (err instanceof SessionEndedError) return;
      showError(getApiError(err, "Couldn't add these titles to your watchlist."));
    } finally {
      if (isCurrentSession(gen)) setAdding(false);
    }
  };

  if (id === null) return <NotFoundPage />;

  const back = (
    <Button icon={<LeftOutlined />} onClick={() => goBack(navigate, { from: typeof from === "string" ? from : null, fallback: "/movies" })} style={{ marginBottom: 16 }}>
      Back
    </Button>
  );

  if (loading && !data) {
    return (
      <div className="detail-container">
        {back}
        <div style={{ display: "flex", justifyContent: "center", paddingTop: 80 }}><Spin size="large" /></div>
      </div>
    );
  }
  if (error || !data) {
    return (
      <div className="detail-container">
        {back}
        <LoadError
          notFound={error === "not-found"}
          title={error === "not-found" ? HEADINGS.notFound : HEADINGS.failed}
          onRetry={error === "not-found" ? undefined : () => setRetry((n) => n + 1)}
        />
      </div>
    );
  }

  const items = data.parts.map((p) => {
    const year = p.releaseDate.slice(0, 4);
    const mark = isUpcomingPart(p, today) ? "Upcoming" : isWatched(p.title.id, "movie") ? "Seen" : "";
    return {
      id: p.title.id,
      posterPath: p.title.posterPath,
      name: p.title.title,
      subtitle: [year, mark].filter(Boolean).join(", "),
      mediaType: "movie" as const,
    };
  });

  return (
    <motion.div variants={pageVariants} initial="initial" animate="animate" exit="exit" transition={{ duration: 0.2 }}>
      <div className="detail-container" style={{ paddingBottom: 16 }}>
        {back}
        {data.backdropPath && (
          <img
            src={`${BACKDROP_URL}${data.backdropPath}`}
            alt=""
            className="collection-backdrop"
          />
        )}
        <Typography.Title level={2} style={{ marginTop: 16 }}>{data.name}</Typography.Title>
        {data.overview && <Typography.Paragraph type="secondary" style={{ maxWidth: 720 }}>{data.overview}</Typography.Paragraph>}

        {released.length > 0 && watchedReady && (
          <div style={{ maxWidth: 360, marginBottom: 16 }}>
            <Typography.Text strong>{seen} of {released.length} seen</Typography.Text>
            <Progress percent={Math.round((seen / released.length) * 100)} showInfo={false} aria-hidden />
          </div>
        )}

        <Space wrap style={{ marginBottom: 24 }}>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={addUnseen}
            loading={adding}
            disabled={!watchedReady || unseen.length === 0}
          >
            {watchedReady && unseen.length > 0 ? `Add unseen to watchlist (${unseen.length})` : "Add unseen to watchlist"}
          </Button>
          <Button icon={<UnorderedListOutlined />} onClick={() => setSaveOpen(true)}>
            Save collection as list
          </Button>
        </Space>

        <MediaCardGrid items={items} mediaType="movie" limit={items.length} />
      </div>

      {/* Mounted only while open: it reads the lists context. */}
      {saveOpen && (
        <SaveAsListDialog
          open
          onClose={() => setSaveOpen(false)}
          heading="Save collection as list"
          defaultName={data.name}
          titles={data.parts.map((p) => p.title)}
        />
      )}
    </motion.div>
  );
}

export default CollectionPage;
