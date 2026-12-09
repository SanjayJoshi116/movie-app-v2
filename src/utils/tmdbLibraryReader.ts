import axios from "axios";
import type { TmdbLibraryItem, TmdbLibraryKind, TmdbLibraryPage } from "../api/userApi";
import { DEFAULT_RETRY_AFTER_MS, MAX_RATE_LIMITED_TRIES } from "./pacedLookup";
import { parseRetryAfter } from "./retryWait";

/** The same 429 handling as the import lookups: tries per page, and the wait
 *  after a 429 without a usable Retry-After header. */
export { DEFAULT_RETRY_AFTER_MS, MAX_RATE_LIMITED_TRIES };

/**
 * Reads a connected TMDB account's ratings and watchlist a page at a time
 * (tmdb-library-import). The endpoint allows 60 requests a minute per user
 * (`tmdb_library` in settings.py), so pages go out one a second, and a 429 is
 * waited out instead of failing the read.
 *
 * Not `pacedLookup`: that runs a known list of independent items in parallel
 * and drops the ones that fail. Here each page says how many follow, and one
 * missing page must stop the read, not be skipped.
 */
export const TMDB_LIBRARY_KINDS: readonly TmdbLibraryKind[] = [
  "rated_movies",
  "rated_tv",
  "watchlist_movies",
  "watchlist_tv",
];

export const PAGE_INTERVAL_MS = 1000;

/** What has been read so far, and where to go on from. Kept by the caller, so
 *  a failed read is retried from the page that failed. */
export interface TmdbLibraryRead {
  items: Record<TmdbLibraryKind, TmdbLibraryItem[]>;
  /** The next page to ask for; null once everything is read. */
  next: { kind: TmdbLibraryKind; page: number } | null;
  /** The kinds this read covers, in order. */
  kinds: readonly TmdbLibraryKind[];
}

/** The rated kinds only: what the rating push compares against (tmdb-rating-push). */
export const TMDB_RATED_KINDS: readonly TmdbLibraryKind[] = ["rated_movies", "rated_tv"];

export function newTmdbLibraryRead(kinds: readonly TmdbLibraryKind[] = TMDB_LIBRARY_KINDS): TmdbLibraryRead {
  return {
    items: { rated_movies: [], rated_tv: [], watchlist_movies: [], watchlist_tv: [] },
    next: { kind: kinds[0]!, page: 1 },
    kinds,
  };
}

export const ratedItems = ({ items }: TmdbLibraryRead) => [...items.rated_movies, ...items.rated_tv];
export const watchlistItems = ({ items }: TmdbLibraryRead) => [...items.watchlist_movies, ...items.watchlist_tv];
export const countRatings = ({ items }: TmdbLibraryRead) => items.rated_movies.length + items.rated_tv.length;
export const countWatchlist = ({ items }: TmdbLibraryRead) => items.watchlist_movies.length + items.watchlist_tv.length;

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export interface ReadOptions {
  fetchPage: (kind: TmdbLibraryKind, page: number) => Promise<TmdbLibraryPage>;
  /** Called after every page that was read. */
  onProgress?: (read: TmdbLibraryRead) => void;
  /** Once true, no further page is asked for (cancelled, or the session ended). */
  shouldStop?: () => boolean;
  /** Tests: replaces the real waits. */
  sleep?: (ms: number) => Promise<void>;
}

/**
 * Reads on from `read.next` until everything is read ("done") or `shouldStop`
 * turns true ("stopped"). Rejects with the page's error when a page fails
 * (anything but a 429 that clears within MAX_RATE_LIMITED_TRIES); `read` then
 * still points at that page, so calling again retries it.
 */
export async function readTmdbLibrary(
  read: TmdbLibraryRead,
  { fetchPage, onProgress, shouldStop, sleep = defaultSleep }: ReadOptions,
): Promise<"done" | "stopped"> {
  let first = true;
  while (read.next) {
    const { kind, page } = read.next;
    let rateLimited = 0;
    let answer: TmdbLibraryPage;
    for (;;) {
      if (!first) await sleep(PAGE_INTERVAL_MS);
      first = false;
      if (shouldStop?.()) return "stopped";
      try {
        answer = await fetchPage(kind, page);
        break;
      } catch (err) {
        const status = axios.isAxiosError(err) ? err.response?.status : undefined;
        if (status !== 429 || ++rateLimited >= MAX_RATE_LIMITED_TRIES) throw err;
        const seconds = axios.isAxiosError(err) ? parseRetryAfter(err.response?.headers?.["retry-after"]) : null;
        await sleep(seconds === null ? DEFAULT_RETRY_AFTER_MS : seconds * 1000);
      }
    }
    // The response of a read that was stopped meanwhile is dropped.
    if (shouldStop?.()) return "stopped";
    read.items[kind].push(...(Array.isArray(answer.items) ? answer.items : []));
    const totalPages = Number.isInteger(answer.totalPages) ? answer.totalPages : page;
    if (page < totalPages) {
      read.next = { kind, page: page + 1 };
    } else {
      const following = read.kinds[read.kinds.indexOf(kind) + 1];
      read.next = following ? { kind: following, page: 1 } : null;
    }
    onProgress?.(read);
  }
  return "done";
}
