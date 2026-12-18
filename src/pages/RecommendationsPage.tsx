import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { motion } from "framer-motion";
import { Alert, Row, Col, Card, Button, Typography, Empty, Spin, Divider, Tooltip, theme } from "antd";
import { StarFilled, BulbOutlined, SearchOutlined, EyeOutlined, InfoCircleOutlined, EyeFilled, EyeInvisibleOutlined, BookOutlined, BookFilled, StopOutlined, SwapOutlined } from "@ant-design/icons";
import { useWatchlistContext } from "../context/WatchlistContext";
import { useWatchedContext } from "../context/WatchedContext";
import { useToast } from "../hooks/useToast";
import { useMuteTitle } from "../hooks/useMuteTitle";
import { useUndoableRemoval } from "../hooks/useUndoableRemoval";
import { useMuteActions } from "../context/MutedTitlesContext";
import type { MediaType } from "../types";
import { resolveFollowedSections } from "../utils/followedSections";
import { getApiError } from "../utils/apiError";
import { RateQueuePrompt } from "../components/RateQueuePrompt";
import {
  fetchForYouRecommendations,
  fetchPersonalizedRecommendations,
  fetchFollowedPeopleRecommendations,
  saveSessionCache,
  currentSessionGeneration,
  isCurrentSession,
  SessionEndedError,
  type PersonalizedRecSection,
  type PersonalizedRecItem,
  type RecommendationsResponse,
} from "../api/userApi";
import { POSTER_URL, pageVariants, WATCHED_GREEN, IN_WATCHLIST_BLUE } from "../constants/ui";
import { useActionIconColor } from "../hooks/useActionIconColor";
import { ScoreTag } from "../components/ScoreTag";
import { InfoTooltip } from "../components/InfoTooltip";
import { MarkWatchedModal } from "../components/MarkWatchedModal";
import { PosterPlaceholder } from "../components/PosterPlaceholder";
import { LoadError } from "../components/LoadError";
import FilterBar from "../components/FilterBar";
import { TYPE_FILTERS, type LibraryTypeFilter } from "../hooks/useLibraryFilters";
import { useSessionChoice, useSessionText } from "../hooks/useSessionState";
import { FONT_SIZE } from "../constants/typography";
import CardLink from "../components/CardLink";
import { usePageTitle } from "../hooks/usePageTitle";
import { TmdbBudgetNote, forYouBudgetText } from "../components/TmdbBudgetNote";
import { useDismissedRecommendations } from "../hooks/useDismissedRecommendations";
import { HiddenRecommendations } from "../components/HiddenRecommendations";
import { mediaLabel } from "../utils/mediaLabel";
import { titleKey } from "../utils/titleKey";
import { matchesQuery } from "../utils/foldText";

const SS_SEARCH = "foryou_search";
const SS_TYPE_FILTER = "foryou_type_filter";

type NavigateFn = (path: string, opts?: object) => void;

/** `from` is the page hosting the card: the detail page's Back returns there. */
const RecCard = memo(function RecCard({ item, navigate, from, onMute, onDismiss }: {
  item: PersonalizedRecSection["items"][number]; navigate: NavigateFn; from: string;
  /** "New from {name}" cards offer Not interested (mute-notification-items). */
  onMute?: (mediaId: number, mediaType: MediaType, title: string) => Promise<void>;
  /** For You and personalized cards offer Don't recommend (dismiss-recommendations). */
  onDismiss?: (item: PersonalizedRecItem) => Promise<void>;
}) {
  const path = `/${item.type === "movie" ? "movie" : "tv"}/${item.id}`;
  const idleIconColor = useActionIconColor();
  // Explicit add/remove, never toggle (like MediaCard): the action is the one
  // the card showed, so a stale render can't run the opposite under its toast.
  const { isIn: isInWatchlist, add: addToWatchlist } = useWatchlistContext();
  const { isWatched, add: addWatched } = useWatchedContext();
  const { unwatch, unlist } = useUndoableRemoval();
  const { showSuccess, showError } = useToast();
  const [showMarkWatchedModal, setShowMarkWatchedModal] = useState(false);
  // Mounted on first open, as in MediaCard: one closed dialog per card is a lot of them.
  const [markWatchedMounted, setMarkWatchedMounted] = useState(false);
  return (
    <>
    <motion.div
      whileHover={{ scale: 1.04, y: -4 }}
      transition={{ type: "spring", stiffness: 300, damping: 20 }}
    >
      <Card
        hoverable
        className="glass-card"
        onClick={() => navigate(path, { state: { from } })}
        cover={
          // Poster-only link (the card has its own buttons); the card's mouse
          // onClick stays, so stop the click there.
          <CardLink to={path} state={{ from }} label={item.title} stopPropagation>
            {item.posterPath ? (
              <img
                src={`${POSTER_URL}${item.posterPath}`}
                alt=""
                loading="lazy"
                className="movie-poster-img"
              />
            ) : (
              <PosterPlaceholder className="movie-poster-img" />
            )}
          </CardLink>
        }
        styles={{ body: { padding: "10px 12px" } }}
        style={{ height: "100%" }}
      >
        <Card.Meta
          title={<span style={{ fontSize: FONT_SIZE.emphasis, lineHeight: "1.3", display: "block" }}>{item.title}</span>}
          description={
            <>
            {/* "New from {name}" items: the person's role on the title (plain text). */}
            {item.role && (
              <Typography.Text type="secondary" ellipsis style={{ fontSize: FONT_SIZE.caption, display: "block" }}>
                {item.role}
              </Typography.Text>
            )}
            {/* Icons only, wrapping to a second line on narrow cards, like MediaCard. */}
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", rowGap: 4, marginTop: 4 }}>
              <ScoreTag score={item.voteAverage}>
                <StarFilled style={{ marginRight: 2 }} />
                {item.voteAverage.toFixed(1)}
              </ScoreTag>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 2 }}>
                <Tooltip title={isWatched(item.id, item.type) ? "Unmark watched" : "Mark as watched"}>
                  <Button
                    size="small"
                    type="text"
                    icon={isWatched(item.id, item.type) ? <EyeFilled /> : <EyeOutlined />}
                    style={{ color: isWatched(item.id, item.type) ? WATCHED_GREEN : idleIconColor }}
                    onClick={async (e) => {
                      e.stopPropagation();
                      if (isWatched(item.id, item.type)) {
                        await unwatch(item.id, item.type, item.title);
                      } else {
                        setMarkWatchedMounted(true);
                        setShowMarkWatchedModal(true);
                      }
                    }}
                    aria-label={`${isWatched(item.id, item.type) ? "Unmark watched" : "Mark as watched"}: ${item.title}`}
                  />
                </Tooltip>
                <Tooltip title={isInWatchlist(item.id, item.type) ? "Remove from watchlist" : "Add to watchlist"}>
                  <Button
                    size="small"
                    type="text"
                    icon={isInWatchlist(item.id, item.type) ? <BookFilled /> : <BookOutlined />}
                    style={{ color: isInWatchlist(item.id, item.type) ? IN_WATCHLIST_BLUE : idleIconColor }}
                    onClick={async (e) => {
                      e.stopPropagation();
                      if (isInWatchlist(item.id, item.type)) { await unlist(item.id, item.type, item.title); return; }
                      try {
                        await addToWatchlist({ id: item.id, type: item.type, title: item.title, posterPath: item.posterPath, voteAverage: item.voteAverage });
                        showSuccess("Added to watchlist");
                      } catch (err) {
                        showError(getApiError(err, "Failed to update watchlist."));
                      }
                    }}
                    aria-label={`${isInWatchlist(item.id, item.type) ? "Remove from watchlist" : "Add to watchlist"}: ${item.title}`}
                  />
                </Tooltip>
                {onMute && (
                  <Tooltip title="Not interested">
                    <Button
                      size="small"
                      type="text"
                      icon={<EyeInvisibleOutlined />}
                      style={{ color: idleIconColor }}
                      onClick={(e) => { e.stopPropagation(); void onMute(item.id, item.type, item.title); }}
                      aria-label={`Not interested: ${item.title}`}
                    />
                  </Tooltip>
                )}
                {onDismiss && (
                  <Tooltip title="Don't recommend">
                    <Button
                      size="small"
                      type="text"
                      icon={<StopOutlined />}
                      style={{ color: idleIconColor }}
                      onClick={(e) => { e.stopPropagation(); void onDismiss(item); }}
                      aria-label={`Don't recommend: ${item.title}`}
                    />
                  </Tooltip>
                )}
                <Tooltip title="Details">
                  <Button
                    size="small"
                    type="primary"
                    ghost
                    icon={<InfoCircleOutlined />}
                    onClick={(e) => { e.stopPropagation(); navigate(path, { state: { from } }); }}
                    aria-label={`Details for ${item.title}`}
                  />
                </Tooltip>
              </div>
            </div>
            </>
          }
        />
      </Card>
    </motion.div>

    {markWatchedMounted && (
    <MarkWatchedModal
      open={showMarkWatchedModal}
      mediaId={item.id}
      mediaType={item.type}
      onCancel={() => setShowMarkWatchedModal(false)}
      onConfirm={async (details) => {
        try {
          await addWatched({ id: item.id, type: item.type, title: item.title, posterPath: item.posterPath, voteAverage: item.voteAverage, ...details });
          showSuccess("Marked as watched");
        } catch (err) {
          showError(getApiError(err, "Failed to mark as watched."));
          throw err; // the dialog stays open with what was typed
        }
        setShowMarkWatchedModal(false);
      }}
    />
    )}
    </>
  );
});

/** How many cards a section shows at once; the rest wait behind "Show others" (rotate-rec-sections). */
export const SECTION_WINDOW = 12;

export function SectionRow({ section, navigate, from = "/recommendations", mutable = false, onDismiss }: {
  section: PersonalizedRecSection; navigate: NavigateFn; from?: string;
  /** A "New from {name}" section: its cards can be muted, and muted ones leave at once. */
  mutable?: boolean;
  /** For You and personalized sections: cards offer Don't recommend. */
  onDismiss?: (item: PersonalizedRecItem) => Promise<void>;
}) {
  const { isMuted } = useMuteActions();
  const { muteTitle } = useMuteTitle();
  const items = mutable ? section.items.filter((i) => !isMuted(i.id, i.type)) : section.items;
  // "New from" sections list all new work in date order: they never rotate.
  const rotates = !mutable && items.length > SECTION_WINDOW;
  // The window is derived from the current items: a dismissal refills it
  // from the rest, and a page past the end (a filter shrank the section)
  // falls back to the first.
  const [page, setPage] = useState(0);
  if (items.length === 0) return null;
  const offset = page * SECTION_WINDOW < items.length ? page * SECTION_WINDOW : 0;
  const shown = rotates ? items.slice(offset, offset + SECTION_WINDOW) : items;
  const showOthers = () => {
    const next = offset + SECTION_WINDOW;
    setPage(next >= items.length ? 0 : next / SECTION_WINDOW);
  };
  return (
    <div key={section.key}>
      <Divider orientation="left">
        <Typography.Text strong style={{ fontSize: FONT_SIZE.emphasis }}>{section.label}</Typography.Text>
      </Divider>
      {rotates && (
        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: -12, marginBottom: 8 }}>
          <Button
            type="text"
            size="small"
            icon={<SwapOutlined />}
            onClick={showOthers}
            aria-label={`Show others: ${section.label}`}
          >
            Show others
          </Button>
        </div>
      )}
      <Row gutter={[16, 20]} style={{ marginBottom: 8 }}>
        {shown.map((item) => (
          <Col key={`${item.type}-${item.id}`} xs={12} sm={8} md={6} lg={4} xl={4}>
            <RecCard
              item={item} navigate={navigate} from={from}
              onMute={mutable ? muteTitle : undefined} onDismiss={mutable ? undefined : onDismiss}
            />
          </Col>
        ))}
      </Row>
    </div>
  );
}

const REC_CACHE_KEY = "cinedb_recommendations";

/** A polled group: still computing, answered ready, or polling stopped first. */
type GroupState = "pending" | "ready" | "gaveUp";
type RecGroup = "forYou" | "personalized" | "followed";
const NO_FAILED_GROUPS: ReadonlySet<RecGroup> = new Set();
const REC_CACHE_TTL = 5 * 60 * 1000; // 5 minutes

interface RecCache {
  sections: PersonalizedRecSection[];
  personalizedSections: PersonalizedRecSection[];
  followedSections: PersonalizedRecSection[];
  scrollY: number;
  ts: number;
  /** False if any group was still loading/computing when saved (missing on old caches). */
  complete?: boolean;
  /** The "more tomorrow" note's facts from the last For You answer (tmdb-budget-notice). */
  budget?: BudgetNote;
  /** The server's seed count (rec-seed-status); missing on old caches, which are then fetched again. */
  seedCount?: number | null;
}

type BudgetNote = { pending?: number; spent?: boolean };

function hasAnyItems(c: RecCache): boolean {
  return [c.sections, c.personalizedSections, c.followedSections].some(
    list => list.some(s => s.items.length > 0),
  );
}

function readRecCache(): RecCache | null {
  try {
    const raw = sessionStorage.getItem(REC_CACHE_KEY);
    if (!raw) return null;
    const parsed: RecCache = JSON.parse(raw);
    if (Date.now() - parsed.ts > REC_CACHE_TTL) return null;
    // An empty snapshot means we left mid-computation last time — treat as a
    // cache miss so the fetch/poll effect runs again instead of showing a
    // permanent empty state.
    if (!hasAnyItems(parsed)) return null;
    return parsed;
  } catch { return null; }
}

function RecommendationsPage() {
  usePageTitle("For You");
  const { token } = theme.useToken();
  const navigate = useNavigate();

  const [search, setSearch] = useSessionText(SS_SEARCH);
  const [typeFilter, setTypeFilter] = useSessionChoice<LibraryTypeFilter>(SS_TYPE_FILTER, TYPE_FILTERS, "all");

  const filterItems = useMemo(() => {
    return (items: PersonalizedRecItem[]) =>
      items.filter((i) => (typeFilter === "all" || i.type === typeFilter) && matchesQuery(i.title, search));
  }, [search, typeFilter]);

  const [cache] = useState<RecCache | null>(readRecCache);
  // What the recommendations are built from, as the server counts it
  // (rec-seed-status): null until an answer says, so the empty state is never
  // decided on the page.
  const [seedCount, setSeedCount] = useState<number | null>(cache?.seedCount ?? null);

  const [sections, setSections] = useState<PersonalizedRecSection[]>(cache?.sections ?? []);
  const [personalizedSections, setPersonalizedSections] = useState<PersonalizedRecSection[]>(cache?.personalizedSections ?? []);
  const [followedSections, setFollowedSections] = useState<PersonalizedRecSection[]>(cache?.followedSections ?? []);
  const [loading, setLoading] = useState(!cache);
  // What each polled group last answered in this visit. Only a complete saved
  // snapshot starts "ready"; anything else must be answered again first.
  const initialGroup: GroupState = cache?.complete ? "ready" : "pending";
  const [forYouState, setForYouState] = useState<GroupState>(initialGroup);
  const [budget, setBudget] = useState<BudgetNote>(cache?.budget ?? {});
  const [personalizedState, setPersonalizedState] = useState<GroupState>(initialGroup);
  const [followedAnswered, setFollowedAnswered] = useState(Boolean(cache?.complete));
  // Groups whose request failed in this visit. A failed group stays "pending",
  // but only the groups still being prepared count as computing.
  const [failedGroups, setFailedGroups] = useState<ReadonlySet<RecGroup>>(NO_FAILED_GROUPS);
  const fetchError = failedGroups.size > 0;
  const [retryToken, setRetryToken] = useState(0);
  const computing =
    (forYouState === "pending" && !failedGroups.has("forYou")) ||
    (personalizedState === "pending" && !failedGroups.has("personalized"));
  const gaveUp = forYouState === "gaveUp" || personalizedState === "gaveUp";
  const noSeeds = seedCount === 0;
  const { showError, showUndo } = useToast();
  const dismissedRecs = useDismissedRecommendations();
  const { dismiss, undismiss, dismissed } = dismissedRecs;
  // dismiss-recommendations: the server leaves dismissed titles out of every
  // later answer; ones dismissed after this answer leave the sections at once.
  // Dismissals touch For You and personalized sections, never "New from".
  const [visibleForYou, visiblePersonalized] = useMemo(() => {
    if (dismissed.length === 0) return [sections, personalizedSections];
    const hidden = new Set(dismissed.map((d) => titleKey(d.mediaId, d.mediaType)));
    const drop = (list: PersonalizedRecSection[]) =>
      list.map((sec) => ({ ...sec, items: sec.items.filter((i) => !hidden.has(titleKey(i.id, i.type))) }));
    return [drop(sections), drop(personalizedSections)];
  }, [dismissed, sections, personalizedSections]);
  const handleUndismiss = useCallback(async (mediaId: number, mediaType: MediaType, title: string) => {
    try {
      await undismiss(mediaId, mediaType);
    } catch (err) {
      if (err instanceof SessionEndedError) return;
      showError(getApiError(err, `Couldn't show ${mediaLabel(title, mediaId)} again.`));
    }
  }, [undismiss, showError]);
  const handleDismiss = useCallback(async (item: PersonalizedRecItem) => {
    const label = mediaLabel(item.title, item.id);
    const gen = currentSessionGeneration();
    try {
      await dismiss(item.id, item.type, item.title);
    } catch (err) {
      if (err instanceof SessionEndedError) return;
      showError(getApiError(err, "Failed to hide this title."));
      return;
    }
    // Undo after a sign-out would act for the next account: it does nothing then.
    showUndo(`Won't be recommended: ${label}`, titleKey(item.id, item.type), () => {
      if (isCurrentSession(gen)) void handleUndismiss(item.id, item.type, item.title);
    });
  }, [dismiss, showError, showUndo, handleUndismiss]);
  // An incomplete snapshot (left mid-computation) is shown but not trusted:
  // the fetch/poll effect still runs and replaces it once the backend is ready.
  // One saved without the seed count is fetched again for it, and so is one
  // saved with none: titles watched or rated since must not stay unseen.
  const hasFetched = useRef(Boolean(cache?.complete && cache.seedCount));

  // Restore scroll once on mount if cache hit — rAF fires after browser's own scroll restoration
  useEffect(() => {
    if (!cache?.scrollY) return;
    const id = requestAnimationFrame(() => window.scrollTo(0, cache.scrollY));
    return () => cancelAnimationFrame(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep ref to latest data so unmount cleanup captures current values.
  // Complete only once every group answered "ready" in this visit: leaving
  // before that (or after polling gave up) must not cache partial groups as final.
  const complete = forYouState === "ready" && personalizedState === "ready" && followedAnswered && !fetchError;
  // Titles dismissed in this visit stay out of the saved snapshot too.
  const latestData = useRef({
    sections: visibleForYou, personalizedSections: visiblePersonalized, followedSections, complete, budget, seedCount,
  });
  useEffect(() => {
    latestData.current = {
      sections: visibleForYou, personalizedSections: visiblePersonalized, followedSections, complete, budget, seedCount,
    };
  });

  // Save to sessionStorage on unmount
  useEffect(() => {
    return () => {
      const { sections: s, personalizedSections: ps, followedSections: fs, complete: c, budget: b, seedCount: n } = latestData.current;
      saveSessionCache(REC_CACHE_KEY, JSON.stringify({
        sections: s, personalizedSections: ps, followedSections: fs, budget: b, seedCount: n,
        scrollY: window.scrollY,
        ts: Date.now(),
        complete: c,
      }));
    };
  }, []);

  // Runs once per visit (and per Retry), never on library changes: marking a
  // card watched here must not refetch and reshuffle every group.
  useEffect(() => {
    if (hasFetched.current) {
      // A saved snapshot stands for the computed groups only. Follows and their
      // scopes change on other pages (the cards link there), so "New from" is
      // asked again on every visit, behind the saved sections; a failure keeps
      // them, and so does one person's failed lookup for theirs.
      let left = false;
      fetchFollowedPeopleRecommendations()
        .then((res) => { if (!left) setFollowedSections((saved) => resolveFollowedSections(res.data, saved)); })
        .catch(() => { /* the saved sections stay */ });
      return () => { left = true; };
    }
    hasFetched.current = true;
    setFailedGroups(NO_FAILED_GROUPS);
    let cancelled = false;
    const fail = (group: RecGroup) => setFailedGroups((prev) => new Set(prev).add(group));
    let pending = 3;
    const timeouts: ReturnType<typeof setTimeout>[] = [];
    const done = () => { if (--pending === 0 && !cancelled) setLoading(false); };

    const POLL_INTERVAL_MS = 3000;
    const MAX_POLLS = 20; // ~1 minute of polling before giving up

    // for-you and personalized are cache-backed and computed in a bg thread on
    // first request — poll until the backend flips status from "pending" to "ready".
    function pollRecommendation(
      fetchFn: () => Promise<{ data: RecommendationsResponse }>,
      onAnswer: (data: RecommendationsResponse) => void,
      setGroupState: (v: GroupState) => void,
      group: RecGroup,
      attempt: number,
    ) {
      fetchFn()
        .then(res => {
          if (cancelled) return;
          onAnswer(res.data);
          if (res.data.status === "unavailable") {
            // No result and nothing computing (the backend is backing off
            // after a TMDB failure): a failed group, not "still computing".
            fail(group);
          } else if (res.data.status !== "pending") {
            setGroupState("ready");
          } else if (attempt < MAX_POLLS) {
            setGroupState("pending");
            timeouts.push(setTimeout(
              () => pollRecommendation(fetchFn, onAnswer, setGroupState, group, attempt + 1),
              POLL_INTERVAL_MS,
            ));
          } else {
            // Still computing after the last poll: not final, say so.
            setGroupState("gaveUp");
          }
        })
        .catch(() => { if (!cancelled) fail(group); })
        .finally(() => { if (attempt === 0) done(); });
    }

    // Both answers carry the same note facts (one stored result); For You's
    // sets them. Both carry the seed count, so either one can decide it.
    pollRecommendation(fetchForYouRecommendations, (data) => {
      setSections(data.sections);
      setBudget({ pending: data.detailsPending, spent: data.tmdbBudgetSpent });
      setSeedCount(data.seedCount);
    }, setForYouState, "forYou", 0);
    pollRecommendation(
      fetchPersonalizedRecommendations, (data) => {
        setPersonalizedSections(data.sections);
        setSeedCount(data.seedCount);
      },
      setPersonalizedState, "personalized", 0,
    );

    fetchFollowedPeopleRecommendations()
      .then(res => { if (!cancelled) { setFollowedSections((saved) => resolveFollowedSections(res.data, saved)); setFollowedAnswered(true); } })
      .catch(() => { if (!cancelled) fail("followed"); })
      .finally(done);

    return () => {
      cancelled = true;
      hasFetched.current = false; // allow retry on StrictMode re-mount
      timeouts.forEach(clearTimeout);
    };
  }, [retryToken]); // eslint-disable-line react-hooks/exhaustive-deps

  const retry = () => {
    hasFetched.current = false;
    setFailedGroups(NO_FAILED_GROUPS);
    setForYouState("pending");
    setPersonalizedState("pending");
    setFollowedAnswered(false);
    setLoading(true);
    setRetryToken((t) => t + 1);
  };

  const countItems = (list: PersonalizedRecSection[]) => list.reduce((acc, s) => acc + s.items.length, 0);
  const totalItems = countItems(visibleForYou) + countItems(visiblePersonalized) + countItems(followedSections);

  const toFilteredSections = (list: PersonalizedRecSection[]) =>
    list
      .map((s) => ({ ...s, items: filterItems(s.items) }))
      .filter((s) => s.items.length > 0);

  const filteredFollowed = toFilteredSections(followedSections);
  const filteredPersonalized = toFilteredSections(visiblePersonalized);
  const filteredForYou = toFilteredSections(visibleForYou);
  const totalFilteredItems = countItems(filteredFollowed) + countItems(filteredPersonalized) + countItems(filteredForYou);

  const hasActiveFilters = search.trim() !== "" || typeFilter !== "all";

  return (
    <motion.div
      variants={pageVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      transition={{ duration: 0.2 }}
    >
      <Typography.Title level={2} style={{ marginBottom: 8 }}>
        For You
        <InfoTooltip title="Built from your own activity: titles like the ones you watched and rated well, picks from the genres you watch most, and new work from people you follow." />
      </Typography.Title>
      {!!seedCount && (
        <Typography.Text type="secondary" style={{ display: "block", marginBottom: 24 }}>
          Recommendations based on {seedCount} title{seedCount !== 1 ? "s" : ""} you've watched or rated
        </Typography.Text>
      )}

      <RateQueuePrompt minCount={3} variant="recommendations" />

      <TmdbBudgetNote pending={budget.pending} spent={budget.spent} text={forYouBudgetText} />

      {totalItems > 0 && (
        <FilterBar
          search={{ value: search, onChange: setSearch, id: "recommendations-search", placeholder: "Search title…" }}
          typeFilter={{ value: typeFilter, onChange: setTypeFilter }}
          showClear={hasActiveFilters}
          onClear={() => { setSearch(""); setTypeFilter("all"); }}
        />
      )}

      {noSeeds ? (
        <Empty
          image={<BulbOutlined className="accent-figure" style={{ fontSize: 48 }} />}
          description={
            <span>
              Nothing to recommend from yet.{" "}
              <Button type="link" onClick={() => navigate("/welcome")} style={{ padding: 0 }}>
                Rate a few titles you've seen
              </Button>
              , or{" "}
              <Button type="link" onClick={() => navigate("/movies")} style={{ padding: 0 }}>
                browse movies
              </Button>{" "}
              or{" "}
              <Button type="link" onClick={() => navigate("/tv")} style={{ padding: 0 }}>
                TV shows
              </Button>{" "}
              and mark them as watched.
            </span>
          }
          style={{ padding: "60px 0" }}
        />
      ) : (
        <>
          {loading && totalItems === 0 && (
            <Spin size="large" style={{ display: "block", margin: "80px auto" }} />
          )}
          {fetchError && (totalItems > 0 || computing) && (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 16 }}
              message="Some recommendations couldn't be loaded."
              action={<Button size="small" onClick={retry}>Retry</Button>}
            />
          )}
          {gaveUp && !fetchError && (
            <Alert
              type="info"
              showIcon
              style={{ marginBottom: 16 }}
              message="Recommendations are taking longer than usual."
              description="Some groups are still being prepared."
              action={<Button size="small" onClick={retry}>Retry</Button>}
            />
          )}
          {filteredFollowed.map((section) => (
            <SectionRow key={section.key} section={section} navigate={navigate} mutable />
          ))}
          {filteredPersonalized.map((section) => (
            <SectionRow key={section.key} section={section} navigate={navigate} onDismiss={handleDismiss} />
          ))}
          {filteredForYou.map((section) => (
            <SectionRow key={section.key} section={section} navigate={navigate} onDismiss={handleDismiss} />
          ))}
          {!loading && totalItems > 0 && totalFilteredItems === 0 && (
            <Empty
              image={<SearchOutlined style={{ fontSize: 48, color: token.colorTextTertiary }} />}
              description="No recommendations match your filters."
              style={{ padding: "60px 0" }}
            />
          )}
          {!loading && totalItems === 0 && computing && (
            <div style={{ textAlign: "center", padding: "60px 0" }}>
              <Spin size="large" />
              <Typography.Paragraph type="secondary" style={{ marginTop: 16 }}>
                Crunching your watch history — this can take a minute for large lists.
              </Typography.Paragraph>
            </div>
          )}
          {!loading && totalItems === 0 && !computing && fetchError && (
            <LoadError title="Couldn't load recommendations" onRetry={retry} />
          )}
          {!loading && totalItems === 0 && !computing && !gaveUp && !fetchError && (
            <Empty
              image={<BulbOutlined style={{ fontSize: 48, color: token.colorTextTertiary }} />}
              description="No recommendations found for the titles you've watched or rated."
              style={{ padding: "60px 0" }}
            />
          )}
          <HiddenRecommendations dismissed={dismissedRecs} onShowAgain={handleUndismiss} />
        </>
      )}
    </motion.div>
  );
}

export default RecommendationsPage;
