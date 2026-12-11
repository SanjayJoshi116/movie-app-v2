import { createContext, useState, useEffect, useCallback, useMemo, useRef, ReactNode } from "react";
import {
  getFollowedCompanies,
  followCompany,
  unfollowCompany,
  currentSessionGeneration,
  isCurrentSession,
  SessionEndedError,
} from "../api/userApi";
import type { FollowedCompanyDTO } from "../types/domain";
import { useAuth } from "./AuthContext";
import { createInflight } from "../utils/inflight";
import { guardedReload } from "../utils/guardedReload";

export interface FollowedCompaniesContextType {
  followed: FollowedCompanyDTO[];
  loading: boolean;
  /** The list failed to load: `followed` isn't the truth, so don't show "not following". */
  error: boolean;
  retry(): void;
  /** After follows changed outside follow()/unfollow() (a restore, a clear). */
  reload(): void;
  /** Another tab changed the list: fetched again only once this tab asked for it. */
  quietReload(): Promise<void>;
  isFollowing(companyId: number): boolean;
  follow(companyId: number, name: string, logoPath: string | null): Promise<void>;
  unfollow(companyId: number): Promise<void>;
  /** Called by `useFollowedCompanies()` consumers; starts the one-time fetch. */
  request(): void;
  /** Bumped after each follow change (the bell refreshes on it). */
  changes: number;
}

export const FollowedCompaniesContext = createContext<FollowedCompaniesContextType | null>(null);

/**
 * The followed studios (follow-studios), built like FollowedPeopleProvider:
 * fetched lazily on first use, loads through guardedReload with a write
 * sequence, results dropped once the session changed, one in-flight slot per
 * studio.
 */
export function FollowedCompaniesProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const [followed, setFollowed] = useState<FollowedCompanyDTO[]>([]);
  const [requested, setRequested] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  const [retryToken, setRetryToken] = useState(0);
  const [changes, setChanges] = useState(0);
  const writeSeq = useRef(0);
  const reloadSeq = useRef(0);
  const inflight = useRef(createInflight({ onSettle: () => { writeSeq.current += 1; } }));

  const load = useCallback((quiet: boolean): Promise<void> => {
    const gen = currentSessionGeneration();
    const live = () => isCurrentSession(gen);
    const fetchIfLive = () => (live() ? getFollowedCompanies() : Promise.reject(new SessionEndedError()));
    return guardedReload(writeSeq, fetchIfLive, (data) => {
      if (live()) { setFollowed(data); setError(false); }
    }, { reloadSeq, onSettled: () => { if (live()) setLoaded(true); } })
      .catch(() => { if (live() && !quiet) setError(true); });
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      setFollowed([]);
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
    return isAuthenticated && requested ? load(true) : Promise.resolve();
  }, [isAuthenticated, requested, load]);

  const reload = useCallback(() => {
    retry();
    setChanges((c) => c + 1);
  }, [retry]);

  const isFollowing = useCallback(
    (companyId: number) => followed.some((f) => f.companyId === companyId),
    [followed],
  );

  const follow = useCallback(
    (companyId: number, name: string, logoPath: string | null) =>
      inflight.current.run(`company-${companyId}`, async () => {
        const gen = currentSessionGeneration();
        const res = await followCompany(companyId, name, logoPath);
        if (!isCurrentSession(gen)) return;
        // Newest first, like the API (-followed_at).
        setFollowed((prev) => [res.data, ...prev.filter((f) => f.companyId !== companyId)]);
        setChanges((c) => c + 1);
      }, "follow"),
    [],
  );

  const unfollow = useCallback(
    (companyId: number) =>
      inflight.current.run(`company-${companyId}`, async () => {
        const gen = currentSessionGeneration();
        await unfollowCompany(companyId);
        if (!isCurrentSession(gen)) return;
        setFollowed((prev) => prev.filter((f) => f.companyId !== companyId));
        setChanges((c) => c + 1);
      }, "unfollow"),
    [],
  );

  const loading = isAuthenticated && !loaded;

  const value = useMemo<FollowedCompaniesContextType>(
    () => ({ followed, loading, error, retry, reload, quietReload, isFollowing, follow, unfollow, request, changes }),
    [followed, loading, error, retry, reload, quietReload, isFollowing, follow, unfollow, request, changes],
  );

  return <FollowedCompaniesContext.Provider value={value}>{children}</FollowedCompaniesContext.Provider>;
}
