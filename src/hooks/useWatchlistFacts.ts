import { useCallback, useEffect, useRef, useState } from "react";
import { currentSessionGeneration, fetchWatchlistFacts, isCurrentSession } from "../api/userApi";
import type { WatchlistFactDTO } from "../types/domain";
import { titleKey } from "../utils/titleKey";
import { useLatestOnly } from "./useLatestOnly";

type Facts = ReadonlyMap<string, WatchlistFactDTO>;

const NO_KEYS: readonly string[] = [];

/**
 * What is known about the watchlist's unwatched titles (tonight-filters), asked
 * for only while `enabled`. The server answers one page of the watchlist at a
 * time and looks up a limited number of titles per request, so this asks
 * again, one request at a time, until the page has none left or a request
 * brings nothing new, then goes on to the next page. `facts` is null until
 * this region's first answer.
 *
 * `wanted`: the titleKeys of the unwatched watchlist titles. One that appears
 * after a check started (added in another tab, or no longer watched) and has
 * no facts starts another check.
 */
export function useWatchlistFacts(enabled: boolean, region: string, wanted: readonly string[] = NO_KEYS) {
  const [answer, setAnswer] = useState<{ region: string; facts: Facts } | null>(null);
  const [status, setStatus] = useState<"checking" | "done" | "failed">("checking");
  const latest = useLatestOnly();
  const wantedRef = useRef(wanted);
  const askedRef = useRef<ReadonlySet<string>>(new Set());
  useEffect(() => { wantedRef.current = wanted; }, [wanted]);

  const check = useCallback(async () => {
    const isLatest = latest.start();
    // A late answer after sign-out belongs to the previous account.
    const gen = currentSessionGeneration();
    const current = () => isLatest() && isCurrentSession(gen);
    askedRef.current = new Set(wantedRef.current);
    setStatus("checking");
    try {
      const facts = new Map<string, WatchlistFactDTO>();
      let offset: number | null = 0;
      let left = Infinity;
      while (offset !== null) {
        const { data } = await fetchWatchlistFacts(region, offset);
        if (!current()) return;
        for (const f of data.items ?? []) facts.set(titleKey(f.id, f.type), f);
        setAnswer({ region, facts: new Map(facts) });
        const unchecked = data.unchecked ?? 0;
        if (unchecked > 0 && unchecked < left) {
          left = unchecked; // this page again: it checks more
        } else {
          offset = data.next ?? null;
          left = Infinity;
        }
      }
      setStatus("done");
    } catch {
      if (current()) setStatus("failed");
    }
  }, [latest, region]);

  useEffect(() => {
    if (!enabled) return;
    check();
    return () => {
      latest.cancel();
      setStatus("checking");
    };
  }, [enabled, check, latest]);

  const facts = answer?.region === region ? answer.facts : null;
  useEffect(() => {
    if (!enabled || status !== "done" || facts === null) return;
    if (wanted.some((key) => !facts.has(key) && !askedRef.current.has(key))) check();
  }, [enabled, status, facts, wanted, check]);

  return { facts, status, check };
}
