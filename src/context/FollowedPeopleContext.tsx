import { createContext, useState, useEffect, useCallback, useMemo, useRef, ReactNode } from "react";
import {
  getFollowedPeople,
  followPerson,
  unfollowPerson,
  setFollowScope,
  currentSessionGeneration,
  isCurrentSession,
  SessionEndedError,
  type FollowedPersonEntry,
  type FollowScope,
} from "../api/userApi";
import { useAuth } from "./AuthContext";
import { createInflight } from "../utils/inflight";
import { guardedReload } from "../utils/guardedReload";

export interface FollowedPeopleContextType {
  followed: FollowedPersonEntry[];
  loading: boolean;
  /** The list failed to load: `followed` isn't the truth, so don't show "not following". */
  error: boolean;
  /** Clears `error` and fetches the list again. */
  retry(): void;
  /** After follows changed outside follow()/unfollow() (a backup restore):
   *  fetches again, like retry(), and counts as a follow change, so the
   *  notifications refresh. */
  reload(): void;
  /** Another tab changed the list (cross-tab-library-sync): fetches it again
   *  in the background, keeping the list and `loading`/`error` as they are.
   *  Does nothing until this tab has requested the list. */
  quietReload(): Promise<void>;
  isFollowing(personId: number): boolean;
  /** `scope` defaults to "all" on the server (the follow nudge passes a narrower one). */
  follow(personId: number, name: string, profilePath: string | null, scope?: FollowScope): Promise<void>;
  unfollow(personId: number): Promise<void>;
  /** Saves which of the person's work counts; the list shows it once the
   *  server accepted it. Counts as a follow change (the bell refreshes). */
  setScope(personId: number, scope: FollowScope): Promise<void>;
  /** Called by `useFollowedPeople()` consumers; starts the one-time fetch. */
  request(): void;
  /** Bumped after each successful follow or unfollow (the notifications poller
   *  refreshes on it). Reading it doesn't start the lazy fetch. */
  changes: number;
}

export const FollowedPeopleContext = createContext<FollowedPeopleContextType | null>(null);

/**
 * One app-wide copy of the followed-people list. A grid of PersonCards used to
 * instantiate its own hook per card (N fetches, N unshared copies), so an
 * unfollow on one card never reached the Following page's list.
 *
 * The fetch is lazy: it starts when the first consumer mounts, not on every
 * authenticated page. That keeps it off pages that never show follow state, and
 * out of every e2e base fixture (an unconditional endpoint left unmocked there
 * 401s and redirects the whole test to /login, per CLAUDE.md).
 */
export function FollowedPeopleProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const [followed, setFollowed] = useState<FollowedPersonEntry[]>([]);
  const [requested, setRequested] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  const [retryToken, setRetryToken] = useState(0);
  const [changes, setChanges] = useState(0);
  // Bumped when a follow/unfollow settles: a load that started before it is
  // run again rather than applied (guardedReload), like the library hooks.
  const writeSeq = useRef(0);
  // Numbers each load: an older one (an effect rerun replaced it) is dropped
  // by guardedReload, like the library hooks' reloads.
  const reloadSeq = useRef(0);
  const inflight = useRef(createInflight({ onSettle: () => { writeSeq.current += 1; } }));

  // One load for the first fetch, retries and other tabs' changes. `quiet`
  // (cross-tab-library-sync) keeps a failure silent: the list stays as it was.
  const load = useCallback((quiet: boolean): Promise<void> => {
    const gen = currentSessionGeneration();
    // Dropped once the session changed, so another account's list is never applied.
    const live = () => isCurrentSession(gen);
    // A rerun (a follow settled meanwhile) never goes out for a dead session:
    // after a sign-out it would 401 with no token and force a logout.
    const fetchIfLive = () => (live() ? getFollowedPeople() : Promise.reject(new SessionEndedError()));
    return guardedReload(writeSeq, fetchIfLive, (data) => {
      if (live()) { setFollowed(data); setError(false); }
    }, { reloadSeq, onSettled: () => { if (live()) setLoaded(true); } })
      // Keep whatever we had: an empty list here used to read as "not following
      // anyone" on the Following page and as "Follow" on every person card.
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
    (personId: number) => followed.some((f) => f.personId === personId),
    [followed]
  );

  // Follow and unfollow for one person share an in-flight slot: a repeat of the
  // same action settles with the pending one, the other action runs after it.
  const follow = useCallback(
    (personId: number, name: string, profilePath: string | null, scope?: FollowScope) =>
      inflight.current.run(`person-${personId}`, async () => {
        const gen = currentSessionGeneration();
        const res = await followPerson(personId, name, profilePath, scope);
        if (!isCurrentSession(gen)) return;
        // Newest first, like the API (-followed_at), so a reload doesn't move it.
        setFollowed((prev) => [res.data, ...prev.filter((f) => f.personId !== personId)]);
        setChanges((c) => c + 1);
      }, "follow"),
    []
  );

  const unfollow = useCallback(
    (personId: number) =>
      inflight.current.run(`person-${personId}`, async () => {
        const gen = currentSessionGeneration();
        await unfollowPerson(personId);
        if (!isCurrentSession(gen)) return;
        setFollowed((prev) => prev.filter((f) => f.personId !== personId));
        setChanges((c) => c + 1);
      }, "unfollow"),
    []
  );

  // Same slot as follow/unfollow: a scope change waits for a pending
  // unfollow (and then 404s, reported) instead of racing it.
  const setScope = useCallback(
    (personId: number, scope: FollowScope) =>
      inflight.current.run(`person-${personId}`, async () => {
        const gen = currentSessionGeneration();
        const res = await setFollowScope(personId, scope);
        if (!isCurrentSession(gen)) return;
        setFollowed((prev) => prev.map((f) => (f.personId === personId ? { ...f, scope: res.data.scope } : f)));
        setChanges((c) => c + 1);
      }, `scope-${scope}`),
    []
  );

  const loading = isAuthenticated && !loaded;

  const value = useMemo<FollowedPeopleContextType>(
    () => ({ followed, loading, error, retry, reload, quietReload, isFollowing, follow, unfollow, setScope, request, changes }),
    [followed, loading, error, retry, reload, quietReload, isFollowing, follow, unfollow, setScope, request, changes]
  );

  return <FollowedPeopleContext.Provider value={value}>{children}</FollowedPeopleContext.Provider>;
}
