import { createContext, createElement, useContext, useMemo, useRef, useState, useEffect, useCallback, ReactNode } from "react";
import {
  currentSessionGeneration,
  fetchNewReleaseNotifications,
  isCurrentSession,
  markNotificationsSeen,
} from "../api/userApi";
import type { NewReleaseNotification } from "../api/userApi";
import { useAuth } from "../context/AuthContext";
import { FollowedPeopleContext } from "../context/FollowedPeopleContext";
import { FollowedCompaniesContext } from "../context/FollowedCompaniesContext";
import { useNewsChanged } from "../utils/newsChanges";
import { isPageVisible } from "../utils/pageVisibility";
import { useEpisodeProgressChanged } from "./useEpisodeProgress";
import { useRegion } from "./useRegion";

const POLL_INTERVAL_MS = 3 * 60 * 1000;
/** Follow changes this close together cause one refresh (People: follow ten in a row). */
// Long enough that an import writing batch after batch, with a refresh after
// each at worst, stays under the server's 30 polls a minute.
export const NEWS_REFRESH_DEBOUNCE_MS = 2500;

function useNotificationsState() {
  const { isAuthenticated } = useAuth();
  // Digital release days depend on it: a change gives `refresh` a new identity, which polls at once.
  const region = useRegion();
  const [items, setItems] = useState<NewReleaseNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [hasError, setHasError] = useState(false);
  // The `seenKey`s marked seen this session: a poll that overlaps a mark-seen
  // can still answer with them unread, which would bring the badge back.
  const markedRef = useRef(new Set<string>());
  // Only the latest refresh may apply: an earlier one that answers last (a
  // poll, or the refresh for a previous follow) would replace newer results.
  const requestIdRef = useRef(0);
  // When the last refresh started (0: none this session), and whether an
  // extra poll (what's news changed) fell due while the tab was
  // hidden. A hidden tab sends nothing; on return it polls once if either says
  // it missed something.
  const lastPollAtRef = useRef(0);
  const pendingRefreshRef = useRef(false);

  const refresh = useCallback(async () => {
    lastPollAtRef.current = Date.now();
    pendingRefreshRef.current = false;
    // A poll still in flight at sign-out answers for the previous account:
    // its items reveal whom that account follows.
    const gen = currentSessionGeneration();
    const requestId = ++requestIdRef.current;
    try {
      const { data } = await fetchNewReleaseNotifications(region);
      if (!isCurrentSession(gen) || requestId !== requestIdRef.current) return;
      // Defensive: an unmocked/misconfigured route or unexpected backend
      // response could return something other than {items}:
      // fall back rather than let a downstream .map() throw on undefined.
      const next = (data.items ?? []).map((i) => (
        i.seenKey && markedRef.current.has(i.seenKey) ? { ...i, isUnread: false } : i
      ));
      setItems(next);
      setUnreadCount(next.filter((i) => i.isUnread).length);
      setHasError(false);
    } catch {
      if (!isCurrentSession(gen) || requestId !== requestIdRef.current) return;
      // Background poll — no toast (would be noisy every 3 min if TMDB is
      // rate-limited), but surface it in the dropdown so it's not silently
      // invisible forever.
      setHasError(true);
    }
  }, [region]);

  useEffect(() => {
    if (!isAuthenticated) {
      setItems([]);
      setUnreadCount(0);
      setHasError(false);
      pendingRefreshRef.current = false;
      markedRef.current = new Set();
      return;
    }
    lastPollAtRef.current = 0;
    // Only while visible: hidden tabs spend the per-user notifications rate on
    // a bell nobody sees. A self-rescheduling timeout, so the next poll counts
    // from the last real one after a return.
    let timer: ReturnType<typeof setTimeout> | null = null;
    const stop = () => {
      if (timer !== null) clearTimeout(timer);
      timer = null;
    };
    const schedule = (delay: number) => {
      stop();
      timer = setTimeout(() => {
        timer = null;
        if (!isPageVisible()) return;
        refresh();
        schedule(POLL_INTERVAL_MS);
      }, delay);
    };
    const onVisibilityChange = () => {
      if (!isPageVisible()) {
        stop();
        return;
      }
      const elapsed = Date.now() - lastPollAtRef.current;
      if (pendingRefreshRef.current || elapsed >= POLL_INTERVAL_MS) {
        refresh();
        schedule(POLL_INTERVAL_MS);
      } else if (timer === null) {
        // A quick switch: keep the existing schedule.
        schedule(POLL_INTERVAL_MS - elapsed);
      }
    };
    if (isPageVisible()) {
      refresh();
      schedule(POLL_INTERVAL_MS);
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [isAuthenticated, refresh]);

  // A follow or unfollow, a watched, watchlist or episode progress write in this
  // tab, or progress changed elsewhere (restored, cleared, another tab) changes
  // what's news: refresh soon, not at the next 3-minute tick. Debounced, so a
  // burst of changes is one request and stays under the notifications rate
  // limit. Follows are read straight from the context, because
  // useFollowedPeople() would start that provider's lazy fetch. Studio follows
  // (follow-studios) count too: every counter only grows, so their sum does.
  const [libraryChanges, setLibraryChanges] = useState(0);
  const onLibraryChange = useCallback(() => setLibraryChanges((c) => c + 1), []);
  useEpisodeProgressChanged(onLibraryChange);
  useNewsChanged(onLibraryChange);
  const newsChanges = (useContext(FollowedPeopleContext)?.changes ?? 0)
    + (useContext(FollowedCompaniesContext)?.changes ?? 0) + libraryChanges;
  const seenNewsChanges = useRef(newsChanges);
  useEffect(() => {
    if (newsChanges === seenNewsChanges.current) return;
    seenNewsChanges.current = newsChanges;
    if (!isAuthenticated) return;
    const timer = setTimeout(() => {
      // Hidden: the return to the tab sends it, as one request.
      if (isPageVisible()) refresh();
      else pendingRefreshRef.current = true;
    }, NEWS_REFRESH_DEBOUNCE_MS);
    // A newer change restarts the wait; sign-out or unmount drops it.
    return () => clearTimeout(timer);
  }, [newsChanges, isAuthenticated, refresh]);

  const markSeen = useCallback(async () => {
    const keys = items.flatMap((i) => (i.seenKey ? [i.seenKey] : []));
    const marked = markedRef.current;
    const added = keys.filter((key) => !marked.has(key));
    added.forEach((key) => marked.add(key));
    setUnreadCount(0);
    setItems((prev) => prev.map((i) => ({ ...i, isUnread: false })));
    try {
      await markNotificationsSeen(keys);
    } catch {
      // best-effort — a failed mark-seen just means the badge may reappear next poll
      added.forEach((key) => marked.delete(key));
    }
  }, [items]);

  // Polls now (a mute or unmute changed what's news); only the latest answer applies.
  const refreshNow = useCallback(() => {
    if (isAuthenticated) void refresh();
  }, [isAuthenticated, refresh]);

  return useMemo(
    () => ({ items, unreadCount, hasError, markSeen, refresh: refreshNow }),
    [items, unreadCount, hasError, markSeen, refreshNow],
  );
}

type NotificationsContextType = ReturnType<typeof useNotificationsState>;

export const NotificationsContext = createContext<NotificationsContextType | null>(null);

/**
 * Single poller for the whole app. The bell is mounted in both Sidebar and
 * BottomNav (CSS hides one per breakpoint); with a hook instance each they ran
 * two pollers whose badges could disagree.
 */
export function NotificationsProvider({ children }: { children: ReactNode }) {
  const value = useNotificationsState();
  return createElement(NotificationsContext.Provider, { value }, children);
}

export function useNotifications(): NotificationsContextType {
  const ctx = useContext(NotificationsContext);
  if (ctx === null) throw new Error("useNotifications must be used within NotificationsProvider");
  return ctx;
}
