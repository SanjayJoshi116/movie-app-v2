import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Button, Skeleton, Typography, theme } from "antd";
import { PlayCircleOutlined, ReloadOutlined } from "@ant-design/icons";
import { currentSessionGeneration, fetchUpNext, isCurrentSession, type UpNextData } from "../api/userApi";
import { LoadError } from "../components/LoadError";
import { MediaCardGrid } from "../components/MediaCardGrid";
import { SectionHeader } from "../components/SectionHeader";
import { StartEmpty } from "../components/StartEmpty";
import { useEpisodeProgressChanged } from "../hooks/useEpisodeProgress";
import { useLatestOnly } from "../hooks/useLatestOnly";
import { usePageTitle } from "../hooks/usePageTitle";
import { useToast } from "../hooks/useToast";
import { getApiError } from "../utils/apiError";
import { mediaLabel } from "../utils/mediaLabel";
import { plural } from "../utils/plural";
import { UP_NEXT_GROUPS, upNextNote } from "../utils/upNext";
import { pageVariants } from "../constants/ui";

/**
 * Every show in progress, grouped by whether episodes are waiting (up-next).
 * The server judges each show from the facts the bell already caches; one
 * request checks a limited number of new ones, so the rest are listed as not
 * checked yet, with a way to ask again.
 */
function UpNextPage() {
  usePageTitle("Up Next");
  const { token } = theme.useToken();
  const { showError } = useToast();
  const [data, setData] = useState<UpNextData | null>(null);
  const [failed, setFailed] = useState(false);
  const [checking, setChecking] = useState(false);
  const latestLoad = useLatestOnly();

  // `quiet` keeps the shows already listed on screen (Check again, a change elsewhere).
  const load = useCallback(async (quiet: boolean) => {
    const isLatest = latestLoad.start();
    // A late answer after sign-out belongs to the previous account.
    const gen = currentSessionGeneration();
    const current = () => isLatest() && isCurrentSession(gen);
    if (quiet) setChecking(true);
    else setFailed(false);
    try {
      const res = await fetchUpNext();
      if (current()) setData(res.data);
    } catch (err) {
      if (!current()) return;
      if (quiet) showError(getApiError(err, "Couldn't check these shows."));
      else setFailed(true);
    } finally {
      if (current()) setChecking(false);
    }
  }, [latestLoad, showError]);

  useEffect(() => {
    load(false);
    return () => latestLoad.cancel();
    // Once per visit; showError's identity must not reload the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The library was cleared, or another tab changed progress. Before a first
  // answer there is no list to keep, so that is a plain load.
  const hasData = data !== null;
  useEpisodeProgressChanged(useCallback(() => { load(hasData); }, [load, hasData]));

  let body: React.ReactNode;
  if (failed) {
    body = <LoadError title="Couldn't load your shows" onRetry={() => load(false)} />;
  } else if (data === null) {
    body = <Skeleton active title={false} paragraph={{ rows: 8 }} />;
  } else if (data.items.length === 0) {
    body = (
      <StartEmpty
        icon={<PlayCircleOutlined style={{ fontSize: 48, color: token.colorTextTertiary }} />}
        description="No shows in progress. Track a show's episodes on its page, and it appears here with what's left to watch."
        actions={[{ key: "tv", label: "Browse TV shows", href: "/tv" }]}
      />
    );
  } else {
    body = UP_NEXT_GROUPS.map(({ status, title, hint }) => {
      const shows = data.items.filter((s) => s.status === status);
      if (shows.length === 0) return null;
      return (
        <section key={status} aria-label={title} style={{ marginBottom: 24 }}>
          <SectionHeader title={title} />
          {hint && <Typography.Paragraph type="secondary">{hint}</Typography.Paragraph>}
          {status === "unchecked" && data.pending > 0 && (
            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
              <Typography.Text type="secondary">
                {plural(data.pending, "show is", "shows are")} waiting for details from TMDB.
              </Typography.Text>
              <Button icon={<ReloadOutlined />} loading={checking} onClick={() => load(true)}>Check again</Button>
            </div>
          )}
          <MediaCardGrid
            items={shows.map((s) => ({
              id: s.id, posterPath: s.posterPath, name: mediaLabel(s.title, s.id), subtitle: upNextNote(s),
            }))}
            mediaType="tv"
            limit={shows.length}
          />
        </section>
      );
    });
  }

  return (
    <motion.div variants={pageVariants} initial="initial" animate="animate" exit="exit" transition={{ duration: 0.2 }}>
      <Typography.Title level={2} style={{ marginTop: 0 }}>Up Next</Typography.Title>
      {body}
    </motion.div>
  );
}

export default UpNextPage;
