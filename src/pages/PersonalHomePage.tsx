import { useMemo } from "react";
import { notificationPath, releaseFrom } from "../utils/notificationItem";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Skeleton, Typography, theme } from "antd";
import { HomeOutlined, StarOutlined } from "@ant-design/icons";
import { useAuth } from "../context/AuthContext";
import { useAppContext } from "../context/useAppContext";
import { useWatchedContext } from "../context/WatchedContext";
import { useWatchlistContext } from "../context/WatchlistContext";
import { useRatingsContext } from "../context/RatingsContext";
import { useNotifications } from "../hooks/useNotifications";
import { usePageTitle } from "../hooks/usePageTitle";
import { HomeStrip, StripPoster } from "../components/home/HomeStrip";
import { ContinueWatchingStrip } from "../components/home/ContinueWatchingStrip";
import { ForYouStrip } from "../components/home/ForYouStrip";
import { StartEmpty } from "../components/StartEmpty";
import { LoadError } from "../components/LoadError";
import { countUnrated } from "../utils/ratingQueue";
import { onThisDay, yearsAgoLabel } from "../utils/onThisDay";
import { mediaLabel } from "../utils/mediaLabel";
import { titleKey } from "../utils/titleKey";
import { splitPinned } from "../utils/watchlistPins";
import { pageVariants } from "../constants/ui";
import type { WatchlistEntry } from "../types";

const STRIP_MAX = 8;

/** Pinned titles first (newest pin first), then the newest additions. */
export function watchlistPicks(watchlist: readonly WatchlistEntry[], limit = STRIP_MAX): WatchlistEntry[] {
  const { pinned, rest } = splitPinned(watchlist);
  rest.sort((a, b) => (b.addedAt ?? "").localeCompare(a.addedAt ?? ""));
  return [...pinned, ...rest].slice(0, limit);
}

/**
 * The signed-in start page (personal-home): short strips of what the app
 * already knows, each linking to the page that owns it and hidden when it has
 * nothing to show. Only Continue watching and For You load anything; the rest
 * read the library contexts and the bell's items.
 */
function PersonalHomePage() {
  usePageTitle("Home");
  const { token } = theme.useToken();
  const { user } = useAuth();
  const { watchedList, watchlist, isWatched } = useAppContext();
  const { hasLoaded: watchedLoaded, isLoading: watchedLoading, reload: reloadWatched } = useWatchedContext();
  const { hasLoaded: watchlistLoaded, isLoading: watchlistLoading, reload: reloadWatchlist } = useWatchlistContext();
  const { ratings, hasLoaded: ratingsLoaded, isLoading: ratingsLoading, reload: reloadRatings } = useRatingsContext();
  const { items: news } = useNotifications();

  const unrated = useMemo(
    () => (watchedLoaded && ratingsLoaded ? countUnrated(watchedList, (id, type) => titleKey(id, type) in ratings) : 0),
    [watchedLoaded, ratingsLoaded, watchedList, ratings],
  );
  const picks = useMemo(() => watchlistPicks(watchlist), [watchlist]);
  // The device's today, read once per visit.
  const anniversaries = useMemo(() => onThisDay(watchedList, new Date()), [watchedList]);

  const name = user?.first_name?.trim() || user?.username;
  // Settled without loading (the load failed): an error, never empty strips.
  const libraryFailed = !watchedLoaded || !watchlistLoaded || !ratingsLoaded;
  const retryLibrary = () => {
    // Each failure is recorded in its context's `error`; a still-failed one
    // keeps this screen up.
    if (!watchedLoaded) reloadWatched().catch(() => {});
    if (!watchlistLoaded) reloadWatchlist().catch(() => {});
    if (!ratingsLoaded) reloadRatings().catch(() => {});
  };
  // A new account: nothing watched, nothing on the watchlist, nothing rated,
  // nothing from the bell. The two loading strips hide themselves when empty;
  // Continue watching is mounted either way. Read only once everything loaded.
  const libraryEmpty = watchedList.length === 0 && watchlist.length === 0 && Object.keys(ratings).length === 0 && news.length === 0;

  return (
    <motion.div variants={pageVariants} initial="initial" animate="animate" exit="exit" transition={{ duration: 0.2 }}>
      <Typography.Title level={2} style={{ marginTop: 0 }}>
        {name ? `Welcome back, ${name}` : "Home"}
      </Typography.Title>

      {/* Strips only once the library settled: a new account then gets the
          start actions (plus its one progress request) without a For You
          request made for nothing. */}
      {watchedLoading || watchlistLoading || ratingsLoading ? (
        <Skeleton active title={false} paragraph={{ rows: 6 }} />
      ) : libraryFailed ? (
        <LoadError title="Couldn't load your library" onRetry={retryLibrary} />
      ) : libraryEmpty ? (
        <div className="home-strips">
          {/* Episode progress isn't part of the library check: a show tracked
              but not watched, listed or rated still continues here. The strip
              hides itself when there's none. */}
          <ContinueWatchingStrip isWatched={isWatched} />
          <StartEmpty
          icon={<HomeOutlined style={{ fontSize: 48, color: token.colorTextTertiary }} />}
          description="This page fills in with your shows in progress, titles to rate, news and picks for you."
          actions={[
            { key: "rate", label: "Rate a few titles", icon: <StarOutlined />, href: "/welcome" },
            { key: "browse", label: "Browse movies", href: "/movies" },
          ]}
          />
        </div>
      ) : (
        <div className="home-strips">
          <ContinueWatchingStrip isWatched={isWatched} />

          {unrated > 0 && (
            <HomeStrip title="To rate">
              <Typography.Paragraph style={{ margin: 0 }}>
                {unrated === 1 ? "1 watched title has" : `${unrated} watched titles have`} no rating yet.{" "}
                <Link to="/watched/rate">Rate them</Link>
              </Typography.Paragraph>
            </HomeStrip>
          )}

          {news.length > 0 && (
            <HomeStrip title="New for you" to="/following" linkText="Following">
              {news.slice(0, STRIP_MAX).map((n) => {
                const label = mediaLabel(n.title, n.id);
                return (
                  <StripPoster
                    key={`${n.kind}-${n.type}-${n.id}-${n.season ?? ""}-${n.episode ?? ""}`}
                    to={notificationPath(n)}
                    title={label}
                    posterPath={n.posterPath}
                    note={n.kind === "release" ? releaseFrom(n) : n.kind === "episode" ? `S${n.season} E${n.episode}` : `Season ${n.season}`}
                  />
                );
              })}
            </HomeStrip>
          )}

          {picks.length > 0 && (
            <HomeStrip title="From your watchlist" to="/watchlist" linkText="Watchlist">
              {picks.map((w) => (
                <StripPoster
                  key={titleKey(w.id, w.type)}
                  to={`/${w.type}/${w.id}`}
                  title={mediaLabel(w.title, w.id)}
                  posterPath={w.posterPath}
                  note={w.pinnedAt ? "Pinned" : undefined}
                />
              ))}
            </HomeStrip>
          )}

          <ForYouStrip />

          {anniversaries.length > 0 && (
            <HomeStrip title="On this day" to="/watched" linkText="Watched">
              {anniversaries.map(({ entry, yearsAgo }) => (
                <StripPoster
                  key={titleKey(entry.id, entry.type)}
                  to={`/${entry.type}/${entry.id}`}
                  title={mediaLabel(entry.title, entry.id)}
                  posterPath={entry.posterPath}
                  note={yearsAgoLabel(yearsAgo)}
                />
              ))}
            </HomeStrip>
          )}
        </div>
      )}
    </motion.div>
  );
}

export default PersonalHomePage;
