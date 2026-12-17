import { useState, useEffect, useMemo, useCallback, useRef, useLayoutEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { Typography, Radio, Divider, Row, Col, Card, Tag, Empty, Button, Space, Input, Switch, Alert, theme } from "antd";
import { CalendarOutlined, StarFilled, DownloadOutlined, SearchOutlined, FieldTimeOutlined } from "@ant-design/icons";
import { discoverMovies, discoverTV } from "../api/tmdb";
import { fetchFollowedUpcoming } from "../api/userApi";
import SkeletonCard from "../components/SkeletonCard";
import { InfoTooltip } from "../components/InfoTooltip";
import { PosterPlaceholder } from "../components/PosterPlaceholder";
import CardLink from "../components/CardLink";
import { LoadError } from "../components/LoadError";
import { buildIcs } from "../utils/ics";
import { FONT_SIZE } from "../constants/typography";
import type { TMDBMovieSummary, TMDBTVSummary } from "../types";
import type { WatchlistUpcomingItemDTO } from "../types/domain";
import { POSTER_URL, pageVariants, RATING_GOLD } from "../constants/ui";
import { ScoreTag } from "../components/ScoreTag";
import { formatDateDMY, localISODate } from "../utils/formatDate";
import { plural } from "../utils/plural";
import { RELEASE_WINDOW_DAYS, releaseWindow } from "../utils/releaseWindow";
import { useWatchlistReleases } from "../hooks/useWatchlistReleases";
import { downloadBlob } from "../utils/export";
import { usePageTitle } from "../hooks/usePageTitle";
import { useScrollBehavior } from "../hooks/useScrollBehavior";
import { matchesQuery } from "../utils/foldText";

const SS_SEARCH = "calendar_search";
// "From people you follow" (calendar-followed-people): per tab session, off by default.
const SS_FOLLOWED = "calendar_followed";
// "From your watchlist" (watchlist-releases): the same.
const SS_WATCHLIST = "calendar_watchlist";
/** Followed people named on a card before "+n". */
const FOLLOWED_NAMES_SHOWN = 2;

type MediaFilter = "both" | "movies" | "tv";

interface CalendarItem {
  id: number;
  type: "movie" | "tv";
  title: string;
  posterPath: string | null;
  releaseDate: string;
  voteAverage: number;
  /** Followed people it comes from, when the followed switch added or matched it. */
  followedBy?: string[];
  /** Its release as a watchlist title, when the watchlist switch added or matched it. */
  watchlist?: WatchlistUpcomingItemDTO;
}

interface DateGroup {
  date: string;
  label: string;
  items: CalendarItem[];
}

function formatDateLabel(dateStr: string): string {
  // Add time to avoid timezone offset issues
  const date = new Date(dateStr + "T12:00:00");
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function groupByDate(items: CalendarItem[]): DateGroup[] {
  const map = new Map<string, CalendarItem[]>();
  for (const item of items) {
    if (!map.has(item.releaseDate)) map.set(item.releaseDate, []);
    map.get(item.releaseDate)!.push(item);
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, dateItems]) => ({
      date,
      label: formatDateLabel(date),
      items: dateItems,
    }));
}

const itemKey = (item: CalendarItem) => `${item.type}-${item.id}`;

/** The popular releases plus the followed people's and the watchlist's, once per
 *  title under the day it first came with, marked with where it comes from. */
function mergeMarked(popular: CalendarItem[], marked: CalendarItem[]): CalendarItem[] {
  const byKey = new Map(popular.map((item) => [itemKey(item), item]));
  for (const { followedBy, watchlist, ...item } of marked) {
    byKey.set(itemKey(item), {
      ...(byKey.get(itemKey(item)) ?? item),
      ...(followedBy && { followedBy }),
      ...(watchlist && { watchlist }),
    });
  }
  return [...byKey.values()];
}

function watchlistLabel(release: WatchlistUpcomingItemDTO, shownDay: string): string {
  const what = release.kind === "episode" ? `S${release.season} E${release.episode}`
    : release.kind === "cinema" ? "in cinemas" : "digital release";
  // A title already shown for another release stays under that day.
  const day = release.releaseDate === shownDay ? "" : ` ${formatDateDMY(release.releaseDate)}`;
  return `Watchlist: ${what}${day}${release.usDate ? " (US date)" : ""}`;
}

function followedLabel(people: string[]): string {
  const shown = people.slice(0, FOLLOWED_NAMES_SHOWN).join(", ");
  const more = people.length - FOLLOWED_NAMES_SHOWN;
  return `Followed: ${shown}${more > 0 ? ` +${more}` : ""}`;
}

function exportIcal(groups: DateGroup[]) {
  downloadBlob(new Blob([buildIcs(groups)], { type: "text/calendar;charset=utf-8" }), "cinedb-releases.ics");
}

function CalendarPage() {
  const scrollBehavior = useScrollBehavior();
  usePageTitle("Release Calendar");
  const navigate = useNavigate();
  const location = useLocation();
  const { token } = theme.useToken();
  const locationState = location.state as { scrollY?: number; mediaFilter?: MediaFilter; isReturn?: boolean } | null;
  const isReturning = locationState?.isReturn ?? false;
  const savedScrollY = locationState?.scrollY ?? 0;
  const savedMediaFilter = locationState?.mediaFilter;

  const [mediaFilter, setMediaFilter] = useState<MediaFilter>(
    (isReturning && savedMediaFilter) ? savedMediaFilter : "both"
  );
  const [search, setSearch] = useState(() => sessionStorage.getItem(SS_SEARCH) ?? "");
  const [showFollowed, setShowFollowed] = useState(() => sessionStorage.getItem(SS_FOLLOWED) === "1");
  const [showWatchlist, setShowWatchlist] = useState(() => sessionStorage.getItem(SS_WATCHLIST) === "1");
  // Like the followed part, it loads and fails on its own.
  const fromWatchlist = useWatchlistReleases(showWatchlist);
  const [popular, setPopular] = useState<CalendarItem[]>([]);
  // The followed part loads and fails on its own: the popular releases stay.
  const [followedItems, setFollowedItems] = useState<CalendarItem[]>([]);
  const [followedFailed, setFollowedFailed] = useState(false);
  const [followedUncached, setFollowedUncached] = useState(0);
  const [followedRetry, setFollowedRetry] = useState(0);
  const followedRequestRef = useRef(0);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  // Only the latest fetch may update the page: "All" fetches movies then TV,
  // so it can finish after a later "TV Shows" pick and overwrite it.
  const requestIdRef = useRef(0);
  const didRestoreRef = useRef(false);

  useEffect(() => { sessionStorage.setItem(SS_SEARCH, search); }, [search]);
  useEffect(() => { sessionStorage.setItem(SS_FOLLOWED, showFollowed ? "1" : "0"); }, [showFollowed]);
  useEffect(() => { sessionStorage.setItem(SS_WATCHLIST, showWatchlist ? "1" : "0"); }, [showWatchlist]);

  useEffect(() => {
    const requestId = ++followedRequestRef.current;
    const isCurrent = () => requestId === followedRequestRef.current;
    setFollowedFailed(false);
    if (!showFollowed) {
      setFollowedItems([]);
      setFollowedUncached(0);
      return;
    }
    const { today, future } = releaseWindow();
    fetchFollowedUpcoming(today, future)
      .then(({ data }) => {
        if (!isCurrent()) return;
        setFollowedItems((data.items ?? []).map((i) => ({
          id: i.id, type: i.type, title: i.title, posterPath: i.posterPath, releaseDate: i.releaseDate,
          voteAverage: i.voteAverage, followedBy: i.people,
        })));
        setFollowedUncached(data.uncachedPeople ?? 0);
      })
      .catch(() => {
        if (!isCurrent()) return;
        setFollowedItems([]);
        setFollowedFailed(true);
      });
  }, [showFollowed, followedRetry]);

  const groups = useMemo<DateGroup[]>(() => {
    const watchlist = fromWatchlist.items.map((w): CalendarItem => ({
      id: w.id, type: w.type, title: w.title, posterPath: w.posterPath, releaseDate: w.releaseDate,
      voteAverage: w.voteAverage, watchlist: w,
    }));
    const marked = [...followedItems, ...watchlist].filter((i) =>
      mediaFilter === "both" || (mediaFilter === "movies" ? i.type === "movie" : i.type === "tv"));
    return groupByDate(mergeMarked(popular, marked));
  }, [popular, followedItems, fromWatchlist.items, mediaFilter]);

  const filteredGroups = useMemo<DateGroup[]>(() => {
    if (!search.trim()) return groups;
    return groups
      .map((g) => ({ ...g, items: g.items.filter((i) => matchesQuery(i.title, search)) }))
      .filter((g) => g.items.length > 0);
  }, [groups, search]);

  const jumpToToday = useCallback(() => {
    const today = localISODate(new Date());
    const target = filteredGroups.find((g) => g.date >= today) ?? filteredGroups[0];
    if (target) {
      document.getElementById(`date-${target.date}`)?.scrollIntoView({ behavior: scrollBehavior, block: "start" });
    }
  }, [filteredGroups, scrollBehavior]);

  const fetchCalendar = useCallback(async (filter: MediaFilter) => {
    const requestId = ++requestIdRef.current;
    const isCurrent = () => requestId === requestIdRef.current;
    setLoading(true);
    setLoadFailed(false);
    try {
      // The device's local day, not the UTC one (just after local midnight they differ).
      const { today, future } = releaseWindow();

      const movieParams = {
        "primary_release_date.gte": today,
        "primary_release_date.lte": future,
        // The window's most popular, not its earliest: TMDB dates hundreds of
        // titles per day, so date order filled every page with day one.
        sort_by: "popularity.desc",
        page: 1,
      } as Record<string, string | number>;
      const tvParams = {
        "first_air_date.gte": today,
        "first_air_date.lte": future,
        sort_by: "popularity.desc",
        page: 1,
      } as Record<string, string | number>;

      const allItems: CalendarItem[] = [];

      const fetchAllPages = async <T,>(
        fetcher: (params: Record<string, string | number>) => Promise<{ data: { results: T[]; total_pages: number } }>,
        baseParams: Record<string, string | number>,
      ): Promise<T[]> => {
        const first = await fetcher(baseParams);
        const pages = Math.min(first.data.total_pages, 3);
        const results: T[] = [...first.data.results];
        if (pages > 1) {
          const rest = await Promise.all(
            Array.from({ length: pages - 1 }, (_, i) =>
              fetcher({ ...baseParams, page: i + 2 }).then((r) => r.data.results),
            ),
          );
          rest.forEach((r) => results.push(...r));
        }
        return results;
      };

      // "All" asks for movies and TV at the same time, not one after the other.
      const [movies, shows] = await Promise.all([
        filter === "movies" || filter === "both" ? fetchAllPages<TMDBMovieSummary>(discoverMovies, movieParams) : [],
        filter === "tv" || filter === "both" ? fetchAllPages<TMDBTVSummary>(discoverTV, tvParams) : [],
      ]);
      for (const m of movies) {
        if (m.release_date) {
          allItems.push({
            id: m.id,
            type: "movie",
            title: m.title,
            posterPath: m.poster_path,
            releaseDate: m.release_date,
            voteAverage: m.vote_average,
          });
        }
      }

      for (const t of shows) {
        const date = t.first_air_date;
        if (date) {
          allItems.push({
            id: t.id,
            type: "tv",
            title: t.name,
            posterPath: t.poster_path,
            releaseDate: date,
            voteAverage: t.vote_average,
          });
        }
      }

      const seen = new Set<string>();
      const dedupedItems = allItems.filter((item) => {
        const key = itemKey(item);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });

      if (isCurrent()) setPopular(dedupedItems);
    } catch (err) {
      // A failed or rate-limited TMDB call used to render as "no releases".
      console.error("Error fetching calendar:", err);
      if (isCurrent()) setLoadFailed(true);
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCalendar(mediaFilter);
  }, [mediaFilter, fetchCalendar]);

  useLayoutEffect(() => {
    if (isReturning && savedScrollY > 0 && !didRestoreRef.current && groups.length > 0) {
      didRestoreRef.current = true;
      window.scrollTo(0, savedScrollY);
    }
  }, [groups, isReturning, savedScrollY]);

  return (
    <motion.div
      variants={pageVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      transition={{ duration: 0.2 }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8, flexWrap: "wrap" }}>
        <CalendarOutlined style={{ fontSize: 24, color: RATING_GOLD }} />
        <Typography.Title level={2} style={{ margin: 0, flex: 1 }}>
          Release Calendar
        </Typography.Title>
        {filteredGroups.length > 0 && (
          <Space size={8}>
            {/* What's on screen: the title filter applies to the export too. */}
            <Button icon={<DownloadOutlined />} size="small" onClick={() => exportIcal(filteredGroups)}>
              Export iCal
            </Button>
            <InfoTooltip title="Downloads an .ics file to import into Google/Apple/Outlook calendar." />
          </Space>
        )}
      </div>
      <Typography.Text type="secondary" style={{ display: "block", marginBottom: 16 }}>
        The most popular releases in the next {RELEASE_WINDOW_DAYS} days
        <InfoTooltip title="Release dates are as listed on TMDB and may vary by region/platform." />
      </Typography.Text>

      <Space style={{ marginBottom: 24, flexWrap: "wrap" }}>
        <Radio.Group
          value={mediaFilter}
          onChange={(e) => setMediaFilter(e.target.value)}
          buttonStyle="solid"
        >
          <Radio.Button value="both">All</Radio.Button>
          <Radio.Button value="movies">Movies</Radio.Button>
          <Radio.Button value="tv">TV Shows</Radio.Button>
        </Radio.Group>
        <Input
          id="calendar-search"
          name="search"
          autoComplete="off"
          prefix={<SearchOutlined />}
          placeholder="Search title…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          allowClear
          style={{ width: "100%", maxWidth: 200 }}
        />
        {filteredGroups.length > 0 && (
          <Button icon={<FieldTimeOutlined />} onClick={jumpToToday}>
            Jump to Today
          </Button>
        )}
        {search.trim() !== "" && (
          <Button type="text" onClick={() => setSearch("")}>
            Clear filters
          </Button>
        )}
        <label style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <Switch size="small" checked={showFollowed} onChange={setShowFollowed} />
          <Typography.Text>From people you follow</Typography.Text>
        </label>
        <label style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <Switch size="small" checked={showWatchlist} onChange={setShowWatchlist} />
          <Typography.Text>From your watchlist</Typography.Text>
        </label>
      </Space>

      {showFollowed && !loading && !loadFailed && followedFailed && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message="Couldn't load releases from people you follow"
          action={<Button size="small" onClick={() => setFollowedRetry((n) => n + 1)}>Retry</Button>}
        />
      )}
      {showFollowed && !loading && !loadFailed && !followedFailed && followedUncached > 0 && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="Some followed people's releases aren't loaded yet. They fill in over the next few minutes."
        />
      )}

      {showWatchlist && !loading && !loadFailed && (
        fromWatchlist.status === "failed" ? (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 16 }}
            message="Couldn't load releases from your watchlist"
            action={<Button size="small" onClick={fromWatchlist.load}>Retry</Button>}
          />
        ) : fromWatchlist.unchecked > 0 ? (
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
            message={`${plural(fromWatchlist.unchecked, "watchlist title hasn't", "watchlist titles haven't")} been checked for releases yet.`}
            action={
              <Button size="small" loading={fromWatchlist.status === "loading"} onClick={fromWatchlist.load}>
                Check more
              </Button>
            }
          />
        ) : fromWatchlist.status === "ready" && fromWatchlist.items.length === 0 ? (
          <Alert type="info" showIcon style={{ marginBottom: 16 }} message="Nothing from your watchlist is released in these days." />
        ) : null
      )}

      {loading ? (
        <SkeletonCard count={12} />
      ) : loadFailed ? (
        <LoadError title="Couldn't load upcoming releases" onRetry={() => fetchCalendar(mediaFilter)} />
      ) : filteredGroups.length === 0 ? (
        <Empty
          image={<CalendarOutlined style={{ fontSize: 48, color: token.colorTextTertiary }} />}
          description={
            search.trim()
              ? `No releases match "${search}".`
              : `No upcoming releases in the next ${RELEASE_WINDOW_DAYS} days.`
          }
          style={{ padding: "60px 0" }}
        />
      ) : (
        filteredGroups.map((group) => (
          <div key={group.date}>
            <div
              id={`date-${group.date}`}
              style={{ position: "sticky", top: 0, zIndex: 1, background: token.colorBgContainer, paddingTop: 4, paddingBottom: 12 }}
            >
              <Divider orientation="left" style={{ margin: 0 }}>
                <Typography.Text strong style={{ fontSize: FONT_SIZE.emphasis }}>{group.label}</Typography.Text>
              </Divider>
            </div>
            <Row gutter={[12, 16]} style={{ marginBottom: 8 }}>
              {group.items.map((item) => (
                <Col key={`${item.type}-${item.id}`} xs={12} sm={8} md={4} lg={4} xl={4}>
                  <motion.div
                    whileHover={{ scale: 1.04, y: -4 }}
                    transition={{ type: "spring", stiffness: 300, damping: 20 }}
                  >
                    {/* Named by its text (title, type, score, where it's from), like MediaCardGrid. */}
                    <CardLink
                      to={`/${item.type}/${item.id}`}
                      onNavigate={() => navigate(`/${item.type}/${item.id}`, { state: { from: "/calendar", scrollY: window.scrollY, mediaFilter, isReturn: false } })}
                    >
                    <Card
                      hoverable
                      className="glass-card"
                      cover={
                        item.posterPath ? (
                          <img
                            src={`${POSTER_URL}${item.posterPath}`}
                            alt=""
                            loading="lazy"
                            className="movie-poster-img"
                          />
                        ) : (
                          <PosterPlaceholder className="movie-poster-img" aria-hidden />
                        )
                      }
                      styles={{ body: { padding: "8px 10px" } }}
                      style={{ height: "100%" }}
                    >
                      <Typography.Text
                        strong
                        style={{ fontSize: FONT_SIZE.emphasis, display: "block", marginBottom: 4 }}
                        ellipsis={{ tooltip: item.title }}
                      >
                        {item.title}
                      </Typography.Text>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <Tag color={item.type === "movie" ? "blue" : "purple"} style={{ margin: 0, fontSize: FONT_SIZE.caption, padding: "0 6px" }}>
                          {item.type === "movie" ? "Movie" : "TV"}
                        </Tag>
                        {item.voteAverage > 0 && (
                          <ScoreTag score={item.voteAverage} style={{ fontSize: FONT_SIZE.caption, padding: "0 6px" }}>
                            <StarFilled style={{ marginRight: 2 }} />
                            {item.voteAverage.toFixed(1)}
                          </ScoreTag>
                        )}
                        {item.followedBy && item.followedBy.length > 0 && (
                          <Tag color="gold" style={{ margin: 0, fontSize: FONT_SIZE.caption, padding: "0 6px", maxWidth: "100%", whiteSpace: "normal" }}>
                            {followedLabel(item.followedBy)}
                          </Tag>
                        )}
                        {item.watchlist && (
                          <Tag color="gold" style={{ margin: 0, fontSize: FONT_SIZE.caption, padding: "0 6px", maxWidth: "100%", whiteSpace: "normal" }}>
                            {watchlistLabel(item.watchlist, item.releaseDate)}
                          </Tag>
                        )}
                      </div>
                    </Card>
                    </CardLink>
                  </motion.div>
                </Col>
              ))}
            </Row>
          </div>
        ))
      )}
    </motion.div>
  );
}

export default CalendarPage;
