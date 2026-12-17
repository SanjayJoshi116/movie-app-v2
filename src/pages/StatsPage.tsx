import { useEffect, useState, useRef, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { Row, Col, Card, Typography, Spin, Empty, Tabs, theme } from "antd";
import {
  EyeOutlined,
  VideoCameraOutlined,
  PlaySquareOutlined,
  StarOutlined,
  StarFilled,
  FormOutlined,
  ClockCircleOutlined,
  EditOutlined,
  UnorderedListOutlined,
  BookOutlined,
  BarChartOutlined,
  ImportOutlined,
  UploadOutlined,
} from "@ant-design/icons";
import { InfoTooltip } from "../components/InfoTooltip";
import { HotTakes } from "../components/HotTakes";
import { FONT_SIZE } from "../constants/typography";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
  AreaChart,
  Area,
} from "recharts";
import { fetchStats, type StatsData } from "../api/userApi";
import { POSTER_URL, pageVariants, RATING_GOLD, WATCHED_GREEN, ON_GOLD_TEXT } from "../constants/ui";
import { PosterPlaceholder } from "../components/PosterPlaceholder";
import { LoadError } from "../components/LoadError";
import { StartEmpty } from "../components/StartEmpty";
import CSVUploadModal from "../components/CSVUploadModal";
import ImdbImportModal from "../components/ImdbImportModal";
import { TmdbBudgetNote, statsBudgetText } from "../components/TmdbBudgetNote";
import { formatDateDMY } from "../utils/formatDate";
import { pickKey } from "../utils/queryParams";
import { ratingColor } from "../utils/colors";
import { plural } from "../utils/plural";
import { mediaLabel } from "../utils/mediaLabel";
import { usePageTitle } from "../hooks/usePageTitle";

const { Title, Text } = Typography;

const GOLD = RATING_GOLD;
const BLUE = "#4096ff";
const GREEN = WATCHED_GREEN;
const PURPLE = "#722ed1";
const TEAL = "#13c2c2";
const ORANGE = "#fa8c16";
const RED = "#ff4d4f";
const MAGENTA = "#eb2f96";
const LIME = "#a0d911";
const SKY = "#1890ff";

const PIE_COLORS = [GOLD, BLUE];
const PALETTE = [GOLD, BLUE, PURPLE, TEAL, ORANGE, GREEN, RED, MAGENTA, LIME, SKY];

const CHART_STYLE = { fontSize: FONT_SIZE.caption };

const LANGUAGE_NAMES: Record<string, string> = {
  en: "English", ko: "Korean", ja: "Japanese", fr: "French", es: "Spanish",
  de: "German", it: "Italian", zh: "Chinese", hi: "Hindi", pt: "Portuguese",
  ru: "Russian", ar: "Arabic", tr: "Turkish", th: "Thai", sv: "Swedish",
  da: "Danish", nl: "Dutch", fi: "Finnish", pl: "Polish", no: "Norwegian",
  id: "Indonesian", ta: "Tamil", te: "Telugu", ml: "Malayalam", bn: "Bengali",
  vi: "Vietnamese", cs: "Czech", ro: "Romanian", hu: "Hungarian",
};

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function useCountUp(target: number, duration = 1200): number {
  // Reduced motion: the final number at once, no counting animation.
  const reduceMotion = useReducedMotion();
  const [val, setVal] = useState(reduceMotion ? target : 0);
  const rafRef = useRef<number>(0);
  useEffect(() => {
    if (target === 0 || reduceMotion) { setVal(target); return; }
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      setVal(Math.floor(eased * target));
      if (p < 1) { rafRef.current = requestAnimationFrame(tick); }
      else { setVal(target); }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [target, duration, reduceMotion]);
  return val;
}

function CustomTooltip({ active, payload, label }: { active?: boolean; payload?: { value: number; name: string; color?: string }[]; label?: string }) {
  const { token } = theme.useToken();
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: token.colorBgElevated,
      border: `1px solid ${token.colorBorderSecondary}`,
      borderRadius: 8,
      padding: "8px 12px",
      fontSize: FONT_SIZE.caption,
    }}>
      {label && <div style={{ color: token.colorTextSecondary, marginBottom: 4 }}>{label}</div>}
      {payload.map((p, i) => (
        <div key={i} style={{ color: p.color || token.colorText, fontWeight: 500 }}>
          {p.value} {p.name === "count" ? "items" : p.name}
        </div>
      ))}
    </div>
  );
}

/** What Hours Watched leaves out. Nothing missing, or an older server: no note. */
const runtimeMissingText = (n: number | undefined, rewatches: number | undefined) => {
  if (!n) return undefined;
  // With rewatches, one title can be left out more than once.
  return `${rewatches ? plural(n, "viewing", "viewings") : plural(n, "title", "titles")} not counted`;
};

/** rewatches: later viewings, beside the titles they aren't counted in. */
const rewatchText = (n: number | undefined) => (n ? `plus ${plural(n, "rewatch", "rewatches")}` : undefined);

function StatCard({ title, value, suffix, icon, color, animate = true, tooltip, note }: {
  title: string;
  value: number | string;
  suffix?: string;
  icon: ReactNode;
  color: string;
  animate?: boolean;
  tooltip?: string;
  /** A line under the figure, always visible. */
  note?: string;
}) {
  const { token } = theme.useToken();
  const numVal = typeof value === "number" ? value : 0;
  const animated = useCountUp(animate ? numVal : 0);
  const display = typeof value === "string" ? value : animate ? animated : value;

  return (
    <Card
      className="glass-card"
      style={{ borderTop: `3px solid ${color}`, height: "100%" }}
      styles={{ body: { padding: "16px 20px", position: "relative", overflow: "hidden" } }}
    >
      <div style={{ fontSize: FONT_SIZE.caption, color: token.colorTextSecondary, marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.6px" }}>
        {title}
        {tooltip && <InfoTooltip title={tooltip} />}
      </div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
        <span style={{ fontSize: FONT_SIZE.display, fontWeight: 700, color }}>{display}</span>
        {suffix && <span style={{ fontSize: FONT_SIZE.caption, color: token.colorTextTertiary }}>{suffix}</span>}
      </div>
      {note && <div style={{ fontSize: FONT_SIZE.caption, color: token.colorTextSecondary }}>{note}</div>}
      <div style={{ position: "absolute", bottom: 10, right: 14, opacity: 0.1, fontSize: 42, color, lineHeight: 1 }}>
        {icon}
      </div>
    </Card>
  );
}

interface DayCell { date: string; count: number; future: boolean; }

function buildHeatmapWeeks(dailyActivity: { date: string; count: number }[]): DayCell[][] {
  const activityMap = new Map(dailyActivity.map(d => [d.date, d.count]));
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const start = new Date(today);
  start.setDate(today.getDate() - 363);
  start.setDate(start.getDate() - start.getDay()); // align to Sunday

  const weeks: DayCell[][] = [];
  const cur = new Date(start);

  for (let w = 0; w < 53; w++) {
    const week: DayCell[] = [];
    for (let d = 0; d < 7; d++) {
      const y = cur.getFullYear();
      const mo = String(cur.getMonth() + 1).padStart(2, "0");
      const dy = String(cur.getDate()).padStart(2, "0");
      const dateStr = `${y}-${mo}-${dy}`;
      week.push({ date: dateStr, count: activityMap.get(dateStr) ?? 0, future: cur > today });
      cur.setDate(cur.getDate() + 1);
    }
    weeks.push(week);
  }
  return weeks;
}

function heatColor(count: number, emptyColor: string): string {
  if (count === 0) return emptyColor;
  if (count === 1) return "#1a5c2a";
  if (count <= 3) return "#226e35";
  if (count <= 5) return "#2ea44f";
  return "#39d353";
}

const VISUALLY_HIDDEN: CSSProperties = {
  position: "absolute", width: 1, height: 1, padding: 0, margin: -1, overflow: "hidden",
  clip: "rect(0 0 0 0)", whiteSpace: "nowrap", border: 0,
};

function ActivityHeatmap({ dailyActivity }: { dailyActivity: { date: string; count: number }[] }) {
  const { token } = theme.useToken();
  const [hover, setHover] = useState<{ text: string; x: number; y: number } | null>(null);
  // Keyboard: the grid is one tab stop; arrows move this index over the days
  // (column-major, so ±1 is a day and ±7 a week, like the grid).
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const cellRefs = useRef<(HTMLDivElement | null)[]>([]);
  const weeks = buildHeatmapWeeks(dailyActivity);
  const days = weeks.flat();
  const lastShown = days.reduce((last, d, i) => (d.future ? last : i), 0);
  const CELL = 12;
  const GAP = 2;

  const dayLabel = (day: DayCell) => `${formatDateDMY(day.date)} — ${day.count} item${day.count !== 1 ? "s" : ""}`;

  const activate = (idx: number) => {
    const day = days[idx];
    const cell = cellRefs.current[idx];
    if (!day || !cell) return;
    setActiveIdx(idx);
    cell.scrollIntoView({ block: "nearest", inline: "nearest" });
    const rect = cell.getBoundingClientRect();
    setHover({ text: dayLabel(day), x: rect.right, y: rect.top });
  };

  const KEY_STEP: Record<string, number> = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 };
  const activeDay = activeIdx === null ? undefined : days[activeIdx];

  const monthLabels = weeks.map((week, i) => {
    const d = new Date((week[0]?.date ?? "") + "T00:00:00");
    if (i === 0) return MONTH_NAMES[d.getMonth()];
    const prev = new Date((weeks[i - 1]?.[0]?.date ?? "") + "T00:00:00");
    return d.getMonth() !== prev.getMonth() ? MONTH_NAMES[d.getMonth()] : null;
  });

  return (
    <div style={{ overflowX: "auto", paddingBottom: 4 }}>
      <div style={{ display: "inline-block", minWidth: weeks.length * (CELL + GAP) }}>
        <div style={{ display: "flex", marginBottom: 4 }}>
          {monthLabels.map((label, i) => (
            <div key={i} style={{ width: CELL + GAP, fontSize: FONT_SIZE.caption, color: token.colorTextTertiary, flexShrink: 0 }}>
              {label ?? ""}
            </div>
          ))}
        </div>
        <div
          role="group"
          tabIndex={0}
          aria-label="Watch activity by day, last 52 weeks. Use the arrow keys to read each day."
          style={{ display: "flex", gap: GAP, outline: "none" }}
          onFocus={() => activate(activeIdx ?? lastShown)}
          onBlur={() => { setActiveIdx(null); setHover(null); }}
          onKeyDown={(e) => {
            const step = KEY_STEP[e.key];
            if (step === undefined) return;
            e.preventDefault();
            activate(Math.min(lastShown, Math.max(0, (activeIdx ?? lastShown) + step)));
          }}
        >
          {weeks.map((week, wi) => (
            <div key={wi} style={{ display: "flex", flexDirection: "column", gap: GAP }}>
              {week.map((day, di) => (
                <div
                  key={di}
                  className={day.future ? undefined : `heatmap-cell${activeIdx === wi * 7 + di ? " heatmap-cell-active" : ""}`}
                  ref={(el) => { cellRefs.current[wi * 7 + di] = el; }}
                  style={{
                    width: CELL,
                    height: CELL,
                    borderRadius: 2,
                    backgroundColor: day.future ? "transparent" : heatColor(day.count, token.colorFillTertiary),
                    cursor: "default",
                    ...(activeIdx === wi * 7 + di ? { outline: `2px solid ${token.colorText}`, outlineOffset: 1 } : {}),
                  }}
                  onMouseEnter={(e) => {
                    if (!day.future) {
                      setHover({ text: dayLabel(day), x: e.clientX, y: e.clientY });
                    }
                  }}
                  onMouseMove={(e) => {
                    if (!day.future) {
                      setHover((h) => h && { ...h, x: e.clientX, y: e.clientY });
                    }
                  }}
                  onMouseLeave={() => setHover(null)}
                />
              ))}
            </div>
          ))}
        </div>
        {/* Announces the day the arrow keys land on. */}
        <span id="heatmap-active-day" aria-live="polite" style={VISUALLY_HIDDEN}>
          {activeDay ? dayLabel(activeDay) : ""}
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 8, justifyContent: "flex-end" }}>
          <span style={{ fontSize: FONT_SIZE.caption, color: token.colorTextTertiary }}>Less</span>
          {[0, 1, 2, 4, 6].map((v) => (
            <div key={v} className="heatmap-cell" style={{ width: CELL, height: CELL, borderRadius: 2, backgroundColor: heatColor(v, token.colorFillTertiary) }} />
          ))}
          <span style={{ fontSize: FONT_SIZE.caption, color: token.colorTextTertiary }}>More</span>
        </div>
      </div>
      {hover && createPortal(
        <div style={{
          position: "fixed",
          left: hover.x + 14,
          top: hover.y - 30,
          background: token.colorBgElevated,
          border: `1px solid ${token.colorBorderSecondary}`,
          borderRadius: 6,
          padding: "3px 8px",
          fontSize: FONT_SIZE.caption,
          color: token.colorText,
          pointerEvents: "none",
          zIndex: 9999,
          whiteSpace: "nowrap",
        }}>
          {hover.text}
        </div>,
        document.body
      )}
    </div>
  );
}

function PosterCard({ title, posterPath, badge, mediaType }: {
  title: string;
  posterPath: string | null;
  badge: string;
  mediaType: string;
}) {
  const { token } = theme.useToken();
  return (
    <div style={{ width: 110, flexShrink: 0 }}>
      <div style={{ position: "relative", borderRadius: 6, overflow: "hidden" }}>
        {posterPath ? (
          <img
            src={`${POSTER_URL}${posterPath}`}
            alt={title}
            loading="lazy"
            style={{ width: "100%", display: "block" }}
          />
        ) : (
          <PosterPlaceholder style={{ width: "100%", aspectRatio: "2 / 3" }} />
        )}
        <div style={{
          position: "absolute", top: 6, right: 6,
          background: mediaType === "movie" ? GOLD : BLUE,
          color: ON_GOLD_TEXT, fontSize: FONT_SIZE.caption, fontWeight: 700,
          borderRadius: 3, padding: "1px 4px",
        }}>
          {mediaType === "movie" ? "FILM" : "TV"}
        </div>
      </div>
      <div style={{ fontSize: FONT_SIZE.caption, marginTop: 6, color: token.colorTextSecondary, lineHeight: 1.3, overflow: "hidden", maxHeight: "2.6em" }}>
        {title}
      </div>
      <div style={{ fontSize: FONT_SIZE.caption, color: GOLD, fontWeight: 600, marginTop: 2 }}>{badge}</div>
    </div>
  );
}

function StatsPage() {
  // Recharts animates in JS: neither MotionConfig nor the CSS reduced-motion
  // rule reaches it, so each series is told directly.
  const chartsAnimate = !useReducedMotion();
  usePageTitle("Stats");
  const [data, setData] = useState<StatsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  // teaching-empty-states: the empty page's watched-history import.
  const [importOpen, setImportOpen] = useState<"csv" | "imdb" | null>(null);
  const closeImport = () => { setImportOpen(null); setReloadKey((k) => k + 1); };
  const { token } = theme.useToken();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeStatsTab = pickKey(searchParams.get("tab"), ["top-rated", "recent"], "top-rated");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadFailed(false);
    fetchStats()
      .then((res) => { if (!cancelled) setData(res.data); })
      .catch(() => { if (!cancelled) setLoadFailed(true); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [reloadKey]);

  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", paddingTop: 80 }}>
        <Spin size="large" />
      </div>
    );
  }

  if (loadFailed || !data) {
    return (
      <motion.div variants={pageVariants} initial="initial" animate="animate" exit="exit" transition={{ duration: 0.2 }}>
        <Title level={2} style={{ marginBottom: 24 }}>Your Stats</Title>
        <LoadError title="Couldn't load your stats" onRetry={() => setReloadKey((k) => k + 1)} />
      </motion.div>
    );
  }

  if (data.totalWatched === 0) {
    return (
      <motion.div variants={pageVariants} initial="initial" animate="animate" exit="exit" transition={{ duration: 0.2 }}>
        <Title level={2} style={{ marginBottom: 24 }}>Your Stats</Title>
        <StartEmpty
          icon={<BarChartOutlined style={{ fontSize: 48, color: token.colorTextTertiary }} />}
          description="Your stats fill in as you mark titles watched. Rate a few to start, or bring your history with you."
          actions={[
            { key: "rate", label: "Rate a few titles", icon: <StarOutlined />, href: "/welcome" },
            { key: "csv", label: "Import watched history", icon: <UploadOutlined />, onClick: () => setImportOpen("csv") },
            { key: "imdb", label: "Import from IMDb", icon: <ImportOutlined />, onClick: () => setImportOpen("imdb") },
            { key: "browse", label: "Browse movies", href: "/movies" },
          ]}
        />
        {/* Mounted only while open; closing it reloads the stats for what came in. */}
        {importOpen === "csv" && <CSVUploadModal open onClose={closeImport} />}
        {importOpen === "imdb" && <ImdbImportModal open onClose={closeImport} />}
      </motion.div>
    );
  }

  const mediaTypeData = [
    { name: "Movies", value: data.moviesCount },
    { name: "TV Shows", value: data.tvCount },
  ].filter((d) => d.value > 0);
  // Shares go in the legend, not in labels outside the ring: those were cut off
  // by the card at tablet width (backlog 82). Shown only when both counts are above 0.
  const mediaTypeLegend = (name: string) => {
    const value = name === "Movies" ? data.moviesCount : data.tvCount;
    return `${name} ${Math.round((value / (data.moviesCount + data.tvCount)) * 100)}%`;
  };

  const ratingDist = data.ratingDistribution.filter((d) => d.count > 0);

  const languageData = (data.languageBreakdown ?? []).map(l => ({
    ...l,
    name: LANGUAGE_NAMES[l.language] ?? l.language.toUpperCase(),
  }));

  const hasTopItems = (data.topRatedItems ?? []).length > 0 || (data.recentItems ?? []).length > 0;

  return (
    <motion.div
      className="stats-page"
      variants={pageVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      transition={{ duration: 0.2 }}
    >
      <Title level={2} style={{ marginBottom: 24 }}>Your Stats</Title>

      <TmdbBudgetNote pending={data.metadataPending} spent={data.tmdbBudgetSpent} text={statsBudgetText} />

      {/* Summary cards */}
      <Row gutter={[16, 16]} style={{ marginBottom: 32 }}>
        <Col xs={12} sm={8} md={4}>
          <StatCard
            title="Total Watched"
            value={data.totalWatched}
            icon={<EyeOutlined />}
            color={GREEN}
            note={rewatchText(data.rewatchCount)}
          />
        </Col>
        <Col xs={12} sm={8} md={4}>
          <StatCard title="Movies" value={data.moviesCount} icon={<VideoCameraOutlined />} color={GOLD} />
        </Col>
        <Col xs={12} sm={8} md={4}>
          <StatCard title="TV Shows" value={data.tvCount} icon={<PlaySquareOutlined />} color={BLUE} />
        </Col>
        <Col xs={12} sm={8} md={4}>
          <StatCard
            title="Avg. Your Rating"
            value={data.avgUserRating || "—"}
            suffix={data.avgUserRating ? "/ 10" : ""}
            icon={<StarOutlined />}
            color={GOLD}
            animate={false}
            tooltip="Average of your personal ratings, across titles you've rated."
          />
        </Col>
        <Col xs={12} sm={8} md={4}>
          <StatCard title="Total Ratings" value={data.totalRatings} icon={<FormOutlined />} color={PURPLE} />
        </Col>
        <Col xs={12} sm={8} md={4}>
          <StatCard
            title="Avg. TMDB Rating"
            value={data.avgTmdbRating ?? "—"}
            suffix={data.avgTmdbRating ? "/ 10" : ""}
            icon={<StarFilled />}
            color={TEAL}
            animate={false}
            tooltip="Average TMDB community score for titles you've watched (not your own rating)."
          />
        </Col>
        <Col xs={12} sm={8} md={4}>
          <StatCard
            title="Hours Watched"
            value={Math.round(data.totalRuntimeMinutes / 60)}
            suffix="hrs"
            icon={<ClockCircleOutlined />}
            color={ORANGE}
            tooltip="Adds up each title's runtime: the one you entered, or TMDB's when you left it blank. A show's is an estimate from its number of episodes. Rewatches count too."
            note={runtimeMissingText(data.runtimeMissing, data.rewatchCount)}
          />
        </Col>
        <Col xs={12} sm={8} md={4}>
          <StatCard title="Reviews Written" value={data.reviewsWritten} icon={<EditOutlined />} color={PURPLE} />
        </Col>
        <Col xs={12} sm={8} md={4}>
          <StatCard
            title="My Lists"
            value={data.listsCount}
            suffix={`${data.listsItemsCount} items`}
            icon={<UnorderedListOutlined />}
            color={GOLD}
            animate={false}
          />
        </Col>
        <Col xs={12} sm={8} md={4}>
          <StatCard
            title="Watchlist Backlog"
            value={data.watchlistUnwatched}
            suffix={`of ${data.watchlistTotal}`}
            icon={<BookOutlined />}
            color={BLUE}
            animate={false}
          />
        </Col>
      </Row>

      {/* Library Overview */}
      <Title level={4} style={{ marginBottom: 16 }}>Library Overview</Title>
      <Row gutter={[16, 16]} style={{ marginBottom: 32 }}>
        {mediaTypeData.length > 1 && (
          <Col xs={24} md={10}>
            <Card className="glass-card" title="Movies vs TV Shows">
              <ResponsiveContainer width="100%" height={260}>
                <PieChart>
                  <Pie
                    isAnimationActive={chartsAnimate}
                    data={mediaTypeData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={90}
                  >
                    {mediaTypeData.map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Legend formatter={mediaTypeLegend} />
                  <Tooltip content={<CustomTooltip />} />
                </PieChart>
              </ResponsiveContainer>
            </Card>
          </Col>
        )}

        {ratingDist.length > 0 && (
          <Col xs={24} md={mediaTypeData.length > 1 ? 14 : 24}>
            <Card className="glass-card" title={<>Your Ratings Distribution<InfoTooltip title="Your ratings grouped by nearest whole star." /></>}>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={data.ratingDistribution} style={CHART_STYLE}>
                  <XAxis dataKey="rating" tickFormatter={(v) => `${v}★`} />
                  <YAxis allowDecimals={false} width={28} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar isAnimationActive={chartsAnimate} dataKey="count" radius={[4, 4, 0, 0]}>
                    {data.ratingDistribution.map((entry, i) => (
                      <Cell key={i} fill={ratingColor(Number(entry.rating))} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </Card>
          </Col>
        )}
      </Row>

      {/* Watch History */}
      <Title level={4} style={{ marginBottom: 16 }}>Watch History</Title>
      <Row gutter={[16, 16]} style={{ marginBottom: 32 }}>
        <Col xs={24} md={12}>
          <Card className="glass-card" title={<>Activity Heatmap (Last 52 Weeks)<InfoTooltip title="Counts the titles you marked watched each day." /></>} style={{ height: "100%" }}>
            <ActivityHeatmap dailyActivity={data.dailyActivity ?? []} />
          </Card>
        </Col>

        <Col xs={24} md={12}>
          <Card className="glass-card" title="Watch Activity by Month" style={{ height: "100%" }}>
            {data.monthlyActivity.length > 0 ? (
              <ResponsiveContainer width="100%" height={240}>
                <AreaChart data={data.monthlyActivity} style={CHART_STYLE}>
                  <defs>
                    <linearGradient id="activityGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={BLUE} stopOpacity={0.7} />
                      <stop offset="95%" stopColor={BLUE} stopOpacity={0.05} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="month" />
                  <YAxis allowDecimals={false} width={28} />
                  <Tooltip content={<CustomTooltip />} />
                  <Area isAnimationActive={chartsAnimate} type="monotone" dataKey="count" stroke={BLUE} strokeWidth={2}
                    fill="url(#activityGradient)" dot={{ fill: BLUE, r: 3 }} activeDot={{ r: 5 }} />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <Empty description="No monthly activity yet." style={{ padding: "24px 0" }} />
            )}
          </Card>
        </Col>
      </Row>

      {/* Genres & Origins */}
      <Title level={4} style={{ marginBottom: 16 }}>Genres & Origins</Title>
      <Row gutter={[16, 16]} style={{ marginBottom: 32 }}>
        <Col xs={24} md={12}>
          <Card className="glass-card" title="Top Genres" style={{ height: "100%" }}>
            {data.topGenres.length > 0 ? (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={data.topGenres} layout="vertical" style={CHART_STYLE}>
                  <XAxis type="number" allowDecimals={false} />
                  <YAxis type="category" dataKey="genre" width={110} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar isAnimationActive={chartsAnimate} dataKey="count" radius={[0, 4, 4, 0]}>
                    {data.topGenres.map((_, i) => (
                      <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <Text type="secondary" style={{ display: "block", padding: "24px 0", textAlign: "center" }}>
                {/* Stats backfills genres itself; nothing to visit. */}
                {data.totalWatched > 0
                  ? "Genres are still being looked up for your watched titles. Check back in a minute."
                  : "Mark titles watched to see your top genres."}
              </Text>
            )}
          </Card>
        </Col>

        <Col xs={24} md={12}>
          <Card className="glass-card" title={<>Rating by Genre<InfoTooltip title="Average of your ratings per genre. Only genres with 3+ rated titles are shown." /></>} style={{ height: "100%" }}>
            {(data.ratingByGenre ?? []).length > 0 ? (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={data.ratingByGenre} layout="vertical" style={CHART_STYLE}>
                  <XAxis type="number" domain={[0, 10]} allowDecimals={false} />
                  <YAxis type="category" dataKey="genre" width={110} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar isAnimationActive={chartsAnimate} dataKey="avgRating" name="Avg rating" radius={[0, 4, 4, 0]}>
                    {(data.ratingByGenre ?? []).map((_, i) => (
                      <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <Empty description="Rate 3+ titles in the same genre to see this chart." style={{ padding: "24px 0" }} />
            )}
          </Card>
        </Col>

        <Col xs={24}>
          <Card className="glass-card" title={<>Hot Takes<InfoTooltip title="Your ratings next to TMDB's community score, for titles you watched and rated." /></>}>
            <HotTakes habits={data.ratingHabits} />
          </Card>
        </Col>

        <Col xs={24} md={12}>
          <Card className="glass-card" title="Language Breakdown">
            {languageData.length > 0 ? (
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={languageData} layout="vertical" style={CHART_STYLE}>
                  <XAxis type="number" allowDecimals={false} />
                  <YAxis type="category" dataKey="name" width={80} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar isAnimationActive={chartsAnimate} dataKey="count" radius={[0, 4, 4, 0]}>
                    {languageData.map((_, i) => (
                      <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <Empty description="No language data yet." style={{ padding: "24px 0" }} />
            )}
          </Card>
        </Col>

        <Col xs={24} md={12}>
          <Card className="glass-card" title={<>By Decade<InfoTooltip title="Titles grouped by the decade of their release date." /></>}>
            {(data.decadeBreakdown ?? []).length > 0 ? (
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={data.decadeBreakdown} style={CHART_STYLE}>
                  <XAxis dataKey="decade" />
                  <YAxis allowDecimals={false} width={28} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar isAnimationActive={chartsAnimate} dataKey="count" radius={[4, 4, 0, 0]}>
                    {(data.decadeBreakdown ?? []).map((_, i) => (
                      <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <Empty description="No decade data yet." style={{ padding: "24px 0" }} />
            )}
          </Card>
        </Col>
      </Row>

      {/* Platform Breakdown & Top Items */}
      <Row gutter={[16, 16]} style={{ marginBottom: 32 }}>
        <Col xs={24} md={12}>
          <Card className="glass-card" title={<>Platform Breakdown<InfoTooltip title="Where you watched, based on what you selected when marking titles watched." /></>} style={{ height: "100%" }}>
            {(data.platformBreakdown ?? []).length > 0 ? (
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={data.platformBreakdown} style={CHART_STYLE}>
                  <XAxis dataKey="platform" />
                  <YAxis allowDecimals={false} width={28} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar isAnimationActive={chartsAnimate} dataKey="count" radius={[4, 4, 0, 0]}>
                    {(data.platformBreakdown ?? []).map((_, i) => (
                      <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <Empty description="No platform data yet. Pick a platform when marking titles watched to see this chart." style={{ padding: "24px 0" }} />
            )}
          </Card>
        </Col>

        <Col xs={24} md={12}>
          <Card className="glass-card" title="Top Items" style={{ height: "100%" }}>
            {hasTopItems ? (
              <Tabs
                activeKey={activeStatsTab}
                onChange={(key) => setSearchParams({ tab: key }, { replace: true })}
                items={[
                  {
                    key: "top-rated",
                    label: "Top Rated",
                    children: (data.topRatedItems ?? []).length > 0 ? (
                      <div style={{ display: "flex", gap: 12, overflowX: "auto", paddingBottom: 8 }}>
                        {(data.topRatedItems ?? []).map((item, i) => (
                          <PosterCard
                            key={i}
                            title={mediaLabel(item.title, item.mediaId)}
                            posterPath={item.posterPath}
                            badge={`★ ${item.userRating}`}
                            mediaType={item.mediaType}
                          />
                        ))}
                      </div>
                    ) : (
                      <Empty description="Rate some items to see them here." />
                    ),
                  },
                  {
                    key: "recent",
                    label: "Recently Watched",
                    children: (data.recentItems ?? []).length > 0 ? (
                      <div style={{ display: "flex", gap: 12, overflowX: "auto", paddingBottom: 8 }}>
                        {(data.recentItems ?? []).map((item, i) => (
                          <PosterCard
                            key={i}
                            title={mediaLabel(item.title, item.mediaId)}
                            posterPath={item.posterPath}
                            // Already the watch's local day (yyyy-mm-dd) from the API; display it dd-mm-yyyy.
                            badge={formatDateDMY(item.watchedAt)}
                            mediaType={item.mediaType}
                          />
                        ))}
                      </div>
                    ) : (
                      <Empty description="No recent items." />
                    ),
                  },
                ]}
              />
            ) : (
              <Empty description="Watch or rate titles to see them here." style={{ padding: "24px 0" }} />
            )}
          </Card>
        </Col>
      </Row>
    </motion.div>
  );
}

export default StatsPage;
