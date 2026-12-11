import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  currentSessionGeneration,
  getMutedTitles,
  isCurrentSession,
  muteTitle,
  SessionEndedError,
  unmuteTitle,
} from "../api/userApi";
import type { MediaType } from "../types";
import type { MutedTitleDTO } from "../types/domain";
import { useAuth } from "./AuthContext";
import { NotificationsContext } from "../hooks/useNotifications";
import { createInflight } from "../utils/inflight";
import { guardedReload } from "../utils/guardedReload";
import { titleKey } from "../utils/titleKey";

export interface MutedTitlesContextType {
  muted: MutedTitleDTO[];
  loading: boolean;
  /** The list failed to load: don't show it as empty. */
  error: boolean;
  retry(): void;
  /** After mutes changed outside mute()/unmute() (a restore, a library clear). */
  reload(): void;
  /** Another tab changed the list (cross-tab-library-sync): fetches it again
   *  in the background, keeping the list and `loading`/`error` as they are.
   *  Before this tab requested the list, drops the mutes held locally instead. */
  quietReload(): Promise<void>;
  isMuted(mediaId: number, mediaType: MediaType): boolean;
  /** Resolves once the server has it; the bell refreshes then. */
  mute(mediaId: number, mediaType: MediaType, title: string): Promise<void>;
  unmute(mediaId: number, mediaType: MediaType): Promise<void>;
  /** Starts the one-time list fetch (the Following page's section). */
  request(): void;
}

export const MutedTitlesContext = createContext<MutedTitlesContextType | null>(null);

// Mutes in a row cost one bell refresh: the bell already hides muted items itself.
export const MUTE_REFRESH_DEBOUNCE_MS = 1500;

/**
 * Titles kept out of the bell and "New from" (mute-notification-items). The
 * list loads lazily, only where it's shown; mute and unmute work without it.
 * Mounted inside NotificationsProvider, so a settled mute refreshes the bell.
 */
const without = (list: MutedTitleDTO[], mediaId: number, mediaType: MediaType) =>
  list.filter((m) => !(m.mediaId === mediaId && m.mediaType === mediaType));

export function MutedTitlesProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const notifications = useContext(NotificationsContext);
  // The timer reads the latest refresh through a ref: one captured at
  // scheduling time still believes the session it was made in is signed in.
  const refreshNow = useRef(notifications?.refresh);
  useEffect(() => { refreshNow.current = notifications?.refresh; }, [notifications?.refresh]);
  const refreshTimer = useRef<ReturnType<typeof setTimeout>>();
  const refreshBell = useCallback(() => {
    clearTimeout(refreshTimer.current);
    const gen = currentSessionGeneration();
    refreshTimer.current = setTimeout(() => {
      if (isCurrentSession(gen)) refreshNow.current?.();
    }, MUTE_REFRESH_DEBOUNCE_MS);
  }, []);
  useEffect(() => () => clearTimeout(refreshTimer.current), []);
  const [muted, setMuted] = useState<MutedTitleDTO[]>([]);
  const [requested, setRequested] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  const [retryToken, setRetryToken] = useState(0);
  const writeSeq = useRef(0);
  const reloadSeq = useRef(0);
  const inflight = useRef(createInflight({ onSettle: () => { writeSeq.current += 1; } }));

  // One load for the first fetch, retries and other tabs' changes. `quiet`
  // (cross-tab-library-sync) keeps a failure silent: the list stays as it was.
  const load = useCallback((quiet: boolean): Promise<void> => {
    const gen = currentSessionGeneration();
    const live = () => isCurrentSession(gen);
    const fetchIfLive = () => (live() ? getMutedTitles() : Promise.reject(new SessionEndedError()));
    return guardedReload(writeSeq, fetchIfLive, (data) => {
      if (live()) { setMuted(data); setError(false); }
    }, { reloadSeq, onSettled: () => { if (live()) setLoaded(true); } })
      .catch(() => { if (live() && !quiet) setError(true); });
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      // A refresh due from the signed-in session must not poll signed out.
      clearTimeout(refreshTimer.current);
      setMuted([]);
      setLoaded(false);
      setError(false);
      setRequested(false);
      return;
    }
    if (!requested) return;
    load(false);
  }, [isAuthenticated, requested, retryToken, load]);

  const request = useCallback(() => setRequested(true), []);
  const retry = useCallback(() => {
    setError(false);
    setLoaded(false);
    setRetryToken((t) => t + 1);
  }, []);

  const quietReload = useCallback(() => {
    if (!isAuthenticated) return Promise.resolve();
    if (requested) return load(true);
    // Not loaded here: local state holds only this tab's mutes, which another
    // tab may have undone (an unmute, a clear). Drop them, as reload() does;
    // the server filters muted titles anyway. Fetching the list instead would
    // start the lazy fetch in a tab that never shows it.
    setMuted([]);
    return Promise.resolve();
  }, [isAuthenticated, requested, load]);
  const reload = useCallback(() => {
    // Without the list loaded, local state holds only this session's mutes,
    // which may be gone now (a clear): drop them, the server filters anyway.
    if (!requested) setMuted([]);
    retry();
    refreshBell();
  }, [requested, retry, refreshBell]);

  const mutedKeys = useMemo(() => new Set(muted.map((m) => titleKey(m.mediaId, m.mediaType))), [muted]);
  const isMuted = useCallback(
    (mediaId: number, mediaType: MediaType) => mutedKeys.has(titleKey(mediaId, mediaType)),
    [mutedKeys],
  );

  const mute = useCallback(
    (mediaId: number, mediaType: MediaType, title: string) =>
      inflight.current.run(titleKey(mediaId, mediaType), async () => {
        const gen = currentSessionGeneration();
        const res = await muteTitle(mediaId, mediaType, title);
        if (!isCurrentSession(gen)) return;
        setMuted((prev) => [res.data, ...without(prev, mediaId, mediaType)]);
        refreshBell();
      }, "mute"),
    [refreshBell],
  );

  const unmute = useCallback(
    (mediaId: number, mediaType: MediaType) =>
      inflight.current.run(titleKey(mediaId, mediaType), async () => {
        const gen = currentSessionGeneration();
        await unmuteTitle(mediaId, mediaType);
        if (!isCurrentSession(gen)) return;
        setMuted((prev) => without(prev, mediaId, mediaType));
        refreshBell();
      }, "unmute"),
    [refreshBell],
  );

  const loading = isAuthenticated && !loaded;
  const value = useMemo<MutedTitlesContextType>(
    () => ({ muted, loading, error, retry, reload, quietReload, isMuted, mute, unmute, request }),
    [muted, loading, error, retry, reload, quietReload, isMuted, mute, unmute, request],
  );
  return <MutedTitlesContext.Provider value={value}>{children}</MutedTitlesContext.Provider>;
}

type MuteActions = Pick<MutedTitlesContextType, "mute" | "unmute" | "isMuted">;

const unavailable = () => Promise.reject(new Error("Muting is unavailable here."));
// Outside the provider (a component test that doesn't mount it) nothing is
// muted and a mute fails like a failed request, so the item stays.
const NO_PROVIDER: MuteActions = { isMuted: () => false, mute: unavailable, unmute: unavailable };

/** Mute, unmute and the titles muted so far; doesn't start the list fetch. */
export function useMuteActions(): MuteActions {
  return useContext(MutedTitlesContext) ?? NO_PROVIDER;
}

/** The muted list (the Following page), fetched on first use. */
export function useMutedTitles(): MutedTitlesContextType {
  const ctx = useContext(MutedTitlesContext);
  if (ctx === null) throw new Error("useMutedTitles must be used within MutedTitlesProvider");
  const { request } = ctx;
  useEffect(() => { request(); }, [request]);
  return ctx;
}
