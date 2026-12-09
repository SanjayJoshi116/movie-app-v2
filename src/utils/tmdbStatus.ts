import { useSyncExternalStore } from "react";

/**
 * Whether the TMDB data the app receives is live, a saved copy, or missing
 * because TMDB can't be reached and nothing was saved (tmdb-outage-fallback). Set only by the TMDB client's response interceptor
 * (src/api/tmdb.ts); read through useTmdbStatus(). Not account data, so it
 * isn't reset on sign-out: the next TMDB answer sets it anyway.
 */
export type TmdbStatus = "live" | "saved" | "unreachable";

let status: TmdbStatus = "live";
const listeners = new Set<() => void>();

function set(next: TmdbStatus) {
  if (next === status) return;
  status = next;
  listeners.forEach((l) => l());
}

export const markTmdbLive = () => set("live");
export const markTmdbSaved = () => set("saved");
export const markTmdbUnreachable = () => set("unreachable");

function subscribeTmdbStatus(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const getTmdbStatus = (): TmdbStatus => status;

export function useTmdbStatus(): TmdbStatus {
  return useSyncExternalStore(subscribeTmdbStatus, getTmdbStatus);
}
