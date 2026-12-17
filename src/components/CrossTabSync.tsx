import { useContext, useEffect, useRef } from "react";
import { useAuth } from "../context/AuthContext";
import { WatchedContext } from "../context/WatchedContext";
import { RewatchesContext } from "../context/RewatchesContext";
import { WatchlistContext } from "../context/WatchlistContext";
import { RatingsContext } from "../context/RatingsContext";
import { AbandonedContext } from "../context/AbandonedContext";
import { ListsContext } from "../context/ListsContext";
import { FollowedPeopleContext } from "../context/FollowedPeopleContext";
import { MutedTitlesContext } from "../context/MutedTitlesContext";
import { FollowedCompaniesContext } from "../context/FollowedCompaniesContext";
import { MyServicesContext } from "../context/MyServicesContext";
import { NotificationsContext } from "../hooks/useNotifications";
import { notifyEpisodeProgressChanged } from "../hooks/useEpisodeProgress";
import { notifyDismissedChanged } from "../hooks/useDismissedRecommendations";
import { notifyHiddenPeopleChanged } from "../hooks/useHiddenSuggestions";
import { subscribe, type SyncCollection } from "../utils/crossTabSync";
import { isPageVisible } from "../utils/pageVisibility";

/** Messages this close together cause one reload per collection. */
export const RECEIVE_BATCH_MS = 300;

/**
 * Reloads what another tab of this account changed (cross-tab-library-sync),
 * in the background: library hooks reload quietly (no skeleton, no error), so
 * the page keeps showing its content until the new data lands. A hidden tab
 * waits until it is shown, then reloads once. Mounted once, inside every
 * provider. Contexts are read with useContext, never the lazy readers, so a
 * message never starts the follows or mutes fetch.
 */
export function CrossTabSync() {
  const { user, isAuthenticated } = useAuth();
  const userId = isAuthenticated ? user?.id ?? null : null;

  const watched = useContext(WatchedContext);
  const rewatches = useContext(RewatchesContext);
  const watchlist = useContext(WatchlistContext);
  const ratings = useContext(RatingsContext);
  const abandoned = useContext(AbandonedContext);
  const lists = useContext(ListsContext);
  const followed = useContext(FollowedPeopleContext);
  const followedStudios = useContext(FollowedCompaniesContext);
  const services = useContext(MyServicesContext);
  const muted = useContext(MutedTitlesContext);
  const notifications = useContext(NotificationsContext);

  // The handlers change identity with their providers' state; a batch runs
  // whatever is current when it fires. Each returns once its reload settled.
  const reloaders: Record<SyncCollection, () => Promise<void> | void> = {
    watched: () => watched?.reload({ quiet: true }),
    rewatches: () => rewatches?.quietReload(),
    watchlist: () => watchlist?.reload({ quiet: true }),
    ratings: () => ratings?.reload({ quiet: true }),
    abandoned: () => abandoned?.reload({ quiet: true }),
    lists: () => lists?.reloadLists({ quiet: true }),
    followed: () => followed?.quietReload(),
    followedStudios: () => followedStudios?.quietReload(),
    services: () => services?.quietReload(),
    muted: () => muted?.quietReload(),
    dismissed: () => notifyDismissedChanged("restored"),
    hiddenPeople: () => notifyHiddenPeopleChanged(),
    episodeProgress: () => notifyEpisodeProgressChanged(),
    notifications: () => notifications?.refresh(),
  };
  const latest = useRef(reloaders);
  latest.current = reloaders;

  useEffect(() => {
    if (userId === null) return undefined;
    const pending = new Set<SyncCollection>();
    // One reload per collection at a time: an import in another tab sends a
    // message per chunk, and each reload fetches every page. A message that
    // lands meanwhile runs one more reload once the current one settled.
    const running = new Set<SyncCollection>();
    const again = new Set<SyncCollection>();
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const reloadOne = (c: SyncCollection) => {
      if (running.has(c)) { again.add(c); return; }
      running.add(c);
      Promise.resolve(latest.current[c]()).catch(() => undefined).finally(() => {
        running.delete(c);
        if (again.delete(c) && active) reloadOne(c);
      });
    };
    const run = () => {
      timer = undefined;
      if (!isPageVisible()) return; // waits for visibilitychange
      const due = [...pending];
      pending.clear();
      due.forEach(reloadOne);
    };
    const schedule = () => {
      if (timer === undefined && pending.size > 0 && isPageVisible()) timer = setTimeout(run, RECEIVE_BATCH_MS);
    };
    const unsubscribe = subscribe((message) => {
      if (message.userId !== userId) return; // another account's tab
      message.collections.forEach((c) => pending.add(c));
      schedule();
    });
    const onVisibility = () => schedule();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      // Sign-out or another account: nothing pending carries over.
      unsubscribe();
      document.removeEventListener("visibilitychange", onVisibility);
      clearTimeout(timer);
      active = false;
      pending.clear();
    };
  }, [userId]);

  return null;
}
