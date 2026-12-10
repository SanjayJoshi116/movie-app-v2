import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  currentSessionGeneration,
  dismissRecommendation,
  getDismissedRecommendations,
  isCurrentSession,
  SessionEndedError,
  undismissRecommendation,
} from "../api/userApi";
import type { MediaType } from "../types";
import type { DismissedRecommendationDTO } from "../types/domain";
import { useAuth } from "../context/AuthContext";
import { createInflight } from "../utils/inflight";
import { guardedReload } from "../utils/guardedReload";
import { titleKey } from "../utils/titleKey";

const DISMISSED_CHANGED_EVENT = "cinedb:dismissed-changed";

/** How dismissals changed outside this hook. */
export type DismissedChange = "cleared" | "restored";

/**
 * Dismissals changed outside this hook: an open Hidden list reloads either
 * way. Otherwise a clear empties the local entries (the server has none left),
 * and a restore keeps them (it only adds, and this visit's dismissals still
 * hide their cards).
 */
export function notifyDismissedChanged(change: DismissedChange) {
  window.dispatchEvent(new CustomEvent<DismissedChange>(DISMISSED_CHANGED_EVENT, { detail: change }));
}

const without = (list: DismissedRecommendationDTO[], mediaId: number, mediaType: MediaType) =>
  list.filter((d) => !(d.mediaId === mediaId && d.mediaType === mediaType));

/**
 * Titles hidden from For You (dismiss-recommendations). Only For You uses it,
 * so it is a hook, not a provider. The list loads lazily (`request()`, when
 * the Hidden list opens); dismiss and undismiss work without it, each title on
 * its own inflight slot, and resolve once the server has it.
 */
export function useDismissedRecommendations() {
  const { isAuthenticated } = useAuth();
  const [dismissed, setDismissed] = useState<DismissedRecommendationDTO[]>([]);
  const [requested, setRequested] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  const [retryToken, setRetryToken] = useState(0);
  const writeSeq = useRef(0);
  const reloadSeq = useRef(0);
  const inflight = useRef(createInflight({ onSettle: () => { writeSeq.current += 1; } }));

  useEffect(() => {
    if (!isAuthenticated) {
      setDismissed([]);
      setLoaded(false);
      setError(false);
      setRequested(false);
      return;
    }
    if (!requested) return;
    const gen = currentSessionGeneration();
    const live = () => isCurrentSession(gen);
    const fetchIfLive = () => (live() ? getDismissedRecommendations() : Promise.reject(new SessionEndedError()));
    guardedReload(writeSeq, fetchIfLive, (data) => {
      if (live()) { setDismissed(data); setError(false); }
    }, { reloadSeq, onSettled: () => { if (live()) setLoaded(true); } })
      .catch(() => { if (live()) setError(true); });
  }, [isAuthenticated, requested, retryToken]);

  const request = useCallback(() => setRequested(true), []);
  const retry = useCallback(() => {
    setError(false);
    setLoaded(false);
    setRetryToken((t) => t + 1);
  }, []);

  // A clear or a restore elsewhere: refetch an open list, drop local entries otherwise.
  useEffect(() => {
    const onChanged = (e: Event) => {
      if (requested) retry();
      else if ((e as CustomEvent<DismissedChange>).detail === "cleared") setDismissed([]);
    };
    window.addEventListener(DISMISSED_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(DISMISSED_CHANGED_EVENT, onChanged);
  }, [requested, retry]);

  const dismiss = useCallback(
    (mediaId: number, mediaType: MediaType, title: string) =>
      inflight.current.run(titleKey(mediaId, mediaType), async () => {
        const gen = currentSessionGeneration();
        const res = await dismissRecommendation(mediaId, mediaType, title);
        if (!isCurrentSession(gen)) throw new SessionEndedError();
        setDismissed((prev) => [res.data, ...without(prev, mediaId, mediaType)]);
      }, "dismiss"),
    [],
  );

  const undismiss = useCallback(
    (mediaId: number, mediaType: MediaType) =>
      inflight.current.run(titleKey(mediaId, mediaType), async () => {
        const gen = currentSessionGeneration();
        await undismissRecommendation(mediaId, mediaType);
        if (!isCurrentSession(gen)) throw new SessionEndedError();
        setDismissed((prev) => without(prev, mediaId, mediaType));
      }, "undismiss"),
    [],
  );

  const loading = isAuthenticated && !loaded;
  return useMemo(
    () => ({ dismissed, loading, error, retry, request, dismiss, undismiss }),
    [dismissed, loading, error, retry, request, dismiss, undismiss],
  );
}
