import axios from "axios";
import { SessionEndedError, type TmdbLibraryItem, type TmdbPushResult } from "../api/userApi";
import type { MediaType, RatingEntry } from "../types";
import { DEFAULT_RETRY_AFTER_MS, MAX_RATE_LIMITED_TRIES } from "./pacedLookup";
import { parseRetryAfter } from "./retryWait";
import { PAGE_INTERVAL_MS } from "./tmdbLibraryReader";
import { titleKey } from "./titleKey";

/** Titles per push request (`PUSH_BATCH` in tmdb_views.py). */
export const PUSH_BATCH = 2;

export interface PushTitle {
  mediaId: number;
  mediaType: MediaType;
}

/**
 * The app ratings TMDB is missing or rates differently (tmdb-rating-push).
 * TMDB ratings for titles the app doesn't rate are never touched.
 */
export function ratingsToPush(appRatings: RatingEntry[], tmdbRated: TmdbLibraryItem[]): PushTitle[] {
  const onTmdb = new Map(tmdbRated.map((t) => [titleKey(t.mediaId, t.mediaType), t.userRating]));
  return appRatings
    .filter((r) => onTmdb.get(titleKey(r.id, r.type)) !== r.userRating)
    .map((r) => ({ mediaId: r.id, mediaType: r.type }));
}

/** A push in progress. Kept by the caller, so a failed run resumes where it stopped. */
export interface PushRun {
  titles: PushTitle[];
  /** Index of the next title to send. */
  next: number;
  counts: TmdbPushResult;
}

export const newPushRun = (titles: PushTitle[]): PushRun => ({
  titles, next: 0, counts: { sent: 0, skipped: 0, failed: 0 },
});

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export interface PushOptions {
  push: (items: PushTitle[]) => Promise<TmdbPushResult>;
  onProgress?: (run: PushRun) => void;
  /** Once true, no further request is sent (closed, or the session ended). */
  shouldStop?: () => boolean;
  /** Tests: replaces the real waits. */
  sleep?: (ms: number) => Promise<void>;
}

/**
 * Sends `run`'s titles from `run.next`, PUSH_BATCH per request and one request
 * a second (the `tmdb_push` rate). A 429 is waited out (Retry-After) and the
 * same titles are resent; a 409 (no usable connection, or TMDB refused it)
 * ends the run as "refused". A request that fails otherwise counts its titles
 * as failed and the run goes on. Rejects only when a 429 doesn't clear within
 * MAX_RATE_LIMITED_TRIES; `run` then still points at that batch.
 */
export async function pushRatings(
  run: PushRun,
  { push, onProgress, shouldStop, sleep = defaultSleep }: PushOptions,
): Promise<"done" | "stopped" | "refused"> {
  let first = true;
  while (run.next < run.titles.length) {
    const batch = run.titles.slice(run.next, run.next + PUSH_BATCH);
    let rateLimited = 0;
    let answer: TmdbPushResult;
    for (;;) {
      if (!first) await sleep(PAGE_INTERVAL_MS);
      first = false;
      if (shouldStop?.()) return "stopped";
      try {
        answer = await push(batch);
        break;
      } catch (err) {
        const status = axios.isAxiosError(err) ? err.response?.status : undefined;
        if (status === 409) {
          // TMDB refused the session partway: the titles of this batch the
          // server already handled (in order, before the refused one) are
          // counted and not sent again on a resume.
          const done = axios.isAxiosError(err) ? handledBefore409(err.response?.data) : null;
          if (done) {
            run.counts.sent += done.sent;
            run.counts.skipped += done.skipped;
            run.counts.failed += done.failed;
            run.next += Math.min(batch.length, done.sent + done.skipped + done.failed);
            onProgress?.(run);
          }
          return shouldStop?.() ? "stopped" : "refused";
        }
        if (status === 429) {
          if (++rateLimited >= MAX_RATE_LIMITED_TRIES) throw err;
          const seconds = axios.isAxiosError(err) ? parseRetryAfter(err.response?.headers?.["retry-after"]) : null;
          await sleep(seconds === null ? DEFAULT_RETRY_AFTER_MS : seconds * 1000);
          continue;
        }
        // A session that ended is the caller's to handle, not a failed batch.
        if (err instanceof SessionEndedError) throw err;
        answer = { sent: 0, skipped: 0, failed: batch.length };
        break;
      }
    }
    if (shouldStop?.()) return "stopped";
    run.counts.sent += answer.sent;
    run.counts.skipped += answer.skipped;
    run.counts.failed += answer.failed;
    run.next += batch.length;
    onProgress?.(run);
  }
  return "done";
}

/** The counts a 409 carries when TMDB refused the session partway through a
 *  batch; null for a 409 without them (no session stored at all). */
function handledBefore409(body: unknown): TmdbPushResult | null {
  if (typeof body !== "object" || body === null) return null;
  const b = body as Record<string, unknown>;
  const count = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : null);
  const sent = count(b.sent);
  const skipped = count(b.skipped);
  const failed = count(b.failed);
  if (sent === null || skipped === null || failed === null) return null;
  return { sent, skipped, failed };
}
