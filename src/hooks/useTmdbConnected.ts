import { useEffect, useState } from "react";
import { currentSessionGeneration, getTMDBAuthStatus, isCurrentSession } from "../api/userApi";

/**
 * Whether the account is connected to TMDB and the connection still works
 * (teaching-empty-states). One status request once `enabled` (an empty page
 * that has loaded); `false` until it answers, and on a failure, so an offer
 * built on it is absent rather than a dead button.
 */
export function useTmdbConnected(enabled: boolean): boolean {
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    // A late answer after sign-out belongs to the previous account.
    const gen = currentSessionGeneration();
    getTMDBAuthStatus()
      .then(({ data }) => {
        if (!cancelled && isCurrentSession(gen)) setConnected(data.connected && !data.needsReconnect);
      })
      .catch(() => {
        if (!cancelled && isCurrentSession(gen)) setConnected(false);
      });
    return () => { cancelled = true; };
  }, [enabled]);
  return enabled && connected;
}
