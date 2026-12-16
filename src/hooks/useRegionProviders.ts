import { useCallback, useEffect, useState } from "react";
import { fetchProviderList } from "../api/tmdb";
import type { ServiceInput } from "../api/userApi";
import { mergeProviders } from "../utils/providerList";

// Each region's list, kept for the tab's life: near-static public data, and a
// large answer that every Mark as Watched would otherwise ask for again.
const listsByRegion = new Map<string, Promise<ServiceInput[]>>();

export function resetRegionProvidersForTests(): void {
  listsByRegion.clear();
}

function loadRegion(region: string): Promise<ServiceInput[]> {
  const held = listsByRegion.get(region);
  if (held) return held;
  const load = Promise.all([fetchProviderList("movie", region), fetchProviderList("tv", region)])
    .then(([movie, tv]) => {
      const lists = [movie.data?.results, tv.data?.results];
      // A malformed answer is a failure, never "this region has no services".
      if (!lists.every(Array.isArray)) throw new Error("Malformed provider list.");
      return mergeProviders(lists, region);
    });
  listsByRegion.set(region, load);
  load.catch(() => listsByRegion.delete(region)); // so Retry asks again
  return load;
}

/**
 * Every service TMDB lists for a region, movies and TV together (my-services).
 * `list` is null until this region's answer is here, so nothing is judged by
 * another region's. Fetched only with `enabled`.
 */
export function useRegionProviders(region: string, enabled = true) {
  const [answer, setAnswer] = useState<{ region: string; list: ServiceInput[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    setFailed(false);
    loadRegion(region)
      .then((list) => { if (!cancelled) setAnswer({ region, list }); })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [region, enabled, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { list: answer?.region === region ? answer.list : null, failed, retry };
}
