import { useCallback, useEffect, useState } from "react";
import { fetchWatchlistUpcoming } from "../api/userApi";
import type { WatchlistUpcomingItemDTO } from "../types/domain";
import { releaseWindow } from "../utils/releaseWindow";
import { useLatestOnly } from "./useLatestOnly";
import { useRegion } from "./useRegion";

const NONE: WatchlistUpcomingItemDTO[] = [];

const byDay = (a: WatchlistUpcomingItemDTO, b: WatchlistUpcomingItemDTO) =>
  a.releaseDate.localeCompare(b.releaseDate) || a.title.localeCompare(b.title);

/**
 * The calendar's releases from the watchlist (watchlist-releases), loaded while
 * `enabled`. The server answers one page of the watchlist at a time, so a load
 * asks for every page. Each request looks up a limited number of titles, so
 * `unchecked` says how many are left and `load` asks for more, keeping what is
 * shown.
 */
export function useWatchlistReleases(enabled: boolean) {
  const region = useRegion();
  const [items, setItems] = useState(NONE);
  const [unchecked, setUnchecked] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const latest = useLatestOnly();

  const load = useCallback(async () => {
    const isLatest = latest.start();
    const { today, future } = releaseWindow();
    setStatus("loading");
    try {
      const found: WatchlistUpcomingItemDTO[] = [];
      let left = 0;
      let offset: number | null = 0;
      while (offset !== null) {
        const { data } = await fetchWatchlistUpcoming(today, future, region, offset);
        if (!isLatest()) return;
        found.push(...(data.items ?? NONE));
        left += data.unchecked ?? 0;
        offset = data.next ?? null;
      }
      setItems(found.sort(byDay));
      setUnchecked(left);
      setStatus("ready");
    } catch {
      if (isLatest()) setStatus("failed");
    }
  }, [latest, region]);

  useEffect(() => {
    if (!enabled) return;
    load();
    return () => {
      // Turned off, another region, or left: these days are no longer the answer.
      latest.cancel();
      setItems(NONE);
      setUnchecked(0);
    };
  }, [enabled, load, latest]);

  return { items, unchecked, status, load };
}
