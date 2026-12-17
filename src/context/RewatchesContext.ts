import { createContext, useContext, useEffect } from "react";
import type { RewatchInput } from "../api/userApi";
import type { MediaType } from "../types";
import type { RewatchDTO } from "../types/domain";

export interface RewatchesContextType {
  /** Every rewatch, newest first. Empty until `hasLoaded`. */
  rewatches: RewatchDTO[];
  hasLoaded: boolean;
  /** Never loaded this session: counts are unknown, not 0. */
  error: boolean;
  retry(): void;
  /** Starts the one-time load (the Watched page, a watched title's page). */
  request(): void;
  /** Rewatches changed elsewhere (another tab, a restore, a clear): loads them
   *  again in the background. Does nothing in a tab that never asked for them. */
  quietReload(): Promise<void>;
  /** One title's rewatches, newest first. */
  rewatchesOf(mediaId: number, mediaType: MediaType): RewatchDTO[];
  /** How many a title has, asking the server when the list isn't loaded. */
  countFor(mediaId: number, mediaType: MediaType): Promise<number>;
  /** Resolves false when that viewing (same title, same time) was already logged. */
  log(rewatch: RewatchInput): Promise<boolean>;
  remove(rewatch: RewatchDTO): Promise<void>;
}

/** rewatches: provided by RewatchesProvider, inside WatchedProvider. */
export const RewatchesContext = createContext<RewatchesContextType | null>(null);

const unavailable = () => Promise.reject(new Error("Rewatches are unavailable here."));
// Outside the provider (a component test that doesn't mount it) no title has rewatches.
const NO_PROVIDER: RewatchesContextType = {
  rewatches: [], hasLoaded: true, error: false, retry: () => undefined, request: () => undefined,
  quietReload: () => Promise.resolve(), rewatchesOf: () => [], countFor: () => Promise.resolve(0),
  log: unavailable, remove: unavailable,
};

/** The user's rewatches, loaded on first use with `wanted`. */
export function useRewatches(wanted = true): RewatchesContextType {
  const ctx = useContext(RewatchesContext) ?? NO_PROVIDER;
  const { request } = ctx;
  useEffect(() => { if (wanted) request(); }, [wanted, request]);
  return ctx;
}
