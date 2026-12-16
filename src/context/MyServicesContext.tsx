import { createContext, useState, useEffect, useCallback, useMemo, useRef, ReactNode } from "react";
import {
  addMyService, getMyServices, removeMyService, currentSessionGeneration, isCurrentSession, SessionEndedError, type ServiceInput,
} from "../api/userApi";
import type { StreamingServiceDTO } from "../types/domain";
import { useAuth } from "./AuthContext";
import { createInflight } from "../utils/inflight";
import { guardedReload } from "../utils/guardedReload";

export interface MyServicesContextType {
  services: StreamingServiceDTO[];
  loading: boolean;
  /** The list failed to load, so `services` is empty: read this where "none" and "unknown" differ. */
  error: unknown;
  /** Loads it again: after a failure, or after a restore or a clear changed it. */
  retry(): void;
  /** Another tab changed the list: fetched again only once this tab asked for it. */
  quietReload(): Promise<void>;
  add(service: ServiceInput): Promise<void>;
  remove(providerId: number): Promise<void>;
  /** Called by `useMyServices()` consumers; starts the one-time fetch. */
  request(): void;
}

export const MyServicesContext = createContext<MyServicesContextType | null>(null);

const NONE: StreamingServiceDTO[] = [];

/**
 * The streaming services the user has (my-services), built like the follow
 * providers: fetched lazily on first use, loads through guardedReload, results
 * dropped once the session changed. The server answers each change with the
 * whole list, so changes run in one queue: an older answer can't land last.
 */
export function MyServicesProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const [services, setServices] = useState<StreamingServiceDTO[]>(NONE);
  const [requested, setRequested] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [retryToken, setRetryToken] = useState(0);
  const writeSeq = useRef(0);
  const reloadSeq = useRef(0);
  const inflight = useRef(createInflight({ onSettle: () => { writeSeq.current += 1; } }));

  const load = useCallback((quiet: boolean): Promise<void> => {
    const gen = currentSessionGeneration();
    const live = () => isCurrentSession(gen);
    const fetchIfLive = () => (live() ? getMyServices() : Promise.reject(new SessionEndedError()));
    return guardedReload(writeSeq, fetchIfLive, ({ data }) => {
      if (live()) { setServices(data); setError(null); }
    }, { reloadSeq, onSettled: () => { if (live()) setLoaded(true); } })
      .catch((err) => {
        if (!live() || quiet) return;
        // What was here isn't the truth any more: readers see no services.
        setServices(NONE);
        setError(err);
      });
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      setServices(NONE);
      setLoaded(false);
      setError(null);
      setRequested(false);
      return;
    }
    if (!requested) return;
    load(false);
  }, [isAuthenticated, requested, retryToken, load]);

  const request = useCallback(() => setRequested(true), []);

  const retry = useCallback(() => {
    setError(null);
    setLoaded(false);
    setRetryToken((t) => t + 1);
  }, []);

  const quietReload = useCallback(
    () => (isAuthenticated && requested ? load(true) : Promise.resolve()),
    [isAuthenticated, requested, load],
  );

  // The inflight queue drops a change whose session ended while it waited.
  const change = useCallback((action: string, write: typeof getMyServices) =>
    inflight.current.run("services", async () => {
      const gen = currentSessionGeneration();
      const { data } = await write();
      if (isCurrentSession(gen)) setServices(data);
    }, action), []);

  const add = useCallback((service: ServiceInput) =>
    change(`add-${service.providerId}`, () => addMyService(service)), [change]);

  const remove = useCallback((providerId: number) =>
    change(`remove-${providerId}`, () => removeMyService(providerId)), [change]);

  const loading = isAuthenticated && !loaded;

  const value = useMemo<MyServicesContextType>(
    () => ({ services, loading, error, retry, quietReload, add, remove, request }),
    [services, loading, error, retry, quietReload, add, remove, request],
  );

  return <MyServicesContext.Provider value={value}>{children}</MyServicesContext.Provider>;
}
