import { AxiosError, AxiosHeaders } from "axios";
import type { TmdbLibraryItem, TmdbLibraryKind, TmdbLibraryPage } from "../../api/userApi";
import {
  DEFAULT_RETRY_AFTER_MS,
  MAX_RATE_LIMITED_TRIES,
  PAGE_INTERVAL_MS,
  countRatings,
  countWatchlist,
  newTmdbLibraryRead,
  readTmdbLibrary,
} from "../tmdbLibraryReader";

const item = (mediaId: number, kind: TmdbLibraryKind): TmdbLibraryItem => ({
  mediaId,
  mediaType: kind.endsWith("tv") ? "tv" : "movie",
  title: `T${mediaId}`,
  posterPath: null,
  voteAverage: null,
  ...(kind.startsWith("rated") ? { userRating: 8 } : {}),
});

function httpError(status: number, retryAfter?: string): AxiosError {
  const headers = new AxiosHeaders(retryAfter === undefined ? {} : { "retry-after": retryAfter });
  return new AxiosError("failed", undefined, undefined, undefined, {
    status, statusText: "", headers, config: { headers: new AxiosHeaders() }, data: {},
  });
}

/** Pages per kind; anything not listed is one empty page. */
function server(pages: Partial<Record<TmdbLibraryKind, number>>) {
  const calls: string[] = [];
  const fetchPage = jest.fn(async (kind: TmdbLibraryKind, page: number): Promise<TmdbLibraryPage> => {
    calls.push(`${kind}:${page}`);
    const total = pages[kind] ?? 1;
    return { page, totalPages: total, items: pages[kind] ? [item(calls.length, kind)] : [] };
  });
  return { fetchPage, calls };
}

const noSleep = () => {
  const waits: number[] = [];
  return { waits, sleep: async (ms: number) => { waits.push(ms); } };
};

it("reads every kind and every page in order, one page per interval", async () => {
  const { fetchPage, calls } = server({ rated_movies: 3, watchlist_tv: 2 });
  const { waits, sleep } = noSleep();
  const read = newTmdbLibraryRead();
  const progress: number[] = [];
  const outcome = await readTmdbLibrary(read, {
    fetchPage, sleep, onProgress: (r) => progress.push(countRatings(r) + countWatchlist(r)),
  });
  expect(outcome).toBe("done");
  expect(calls).toEqual([
    "rated_movies:1", "rated_movies:2", "rated_movies:3", "rated_tv:1", "watchlist_movies:1",
    "watchlist_tv:1", "watchlist_tv:2",
  ]);
  expect(read.next).toBeNull();
  expect(countRatings(read)).toBe(3);
  expect(countWatchlist(read)).toBe(2);
  expect(progress).toEqual([1, 2, 3, 3, 3, 4, 5]);
  // No wait before the first page, one interval before each later one.
  expect(waits).toEqual(Array(6).fill(PAGE_INTERVAL_MS));
});

it("waits out a 429 for the time it states, then continues", async () => {
  const { fetchPage } = server({});
  fetchPage.mockRejectedValueOnce(httpError(429, "7"));
  const { waits, sleep } = noSleep();
  const read = newTmdbLibraryRead();
  expect(await readTmdbLibrary(read, { fetchPage, sleep })).toBe("done");
  expect(waits[0]).toBe(7000);
  expect(fetchPage).toHaveBeenCalledTimes(5); // the refused page asked twice
});

it("uses the default wait for a 429 without a usable Retry-After", async () => {
  const { fetchPage } = server({});
  fetchPage.mockRejectedValueOnce(httpError(429));
  const { waits, sleep } = noSleep();
  await readTmdbLibrary(newTmdbLibraryRead(), { fetchPage, sleep });
  expect(waits[0]).toBe(DEFAULT_RETRY_AFTER_MS);
});

it("gives up on a page that stays rate limited", async () => {
  const { fetchPage } = server({});
  fetchPage.mockRejectedValue(httpError(429, "1"));
  const { sleep } = noSleep();
  const read = newTmdbLibraryRead();
  await expect(readTmdbLibrary(read, { fetchPage, sleep })).rejects.toMatchObject({ response: { status: 429 } });
  expect(fetchPage).toHaveBeenCalledTimes(MAX_RATE_LIMITED_TRIES);
  expect(read.next).toEqual({ kind: "rated_movies", page: 1 });
});

it("a failed page stops the read and a second call retries from that page", async () => {
  const { fetchPage, calls } = server({ rated_movies: 3 });
  fetchPage.mockImplementationOnce(async (kind, page) => ({ page, totalPages: 3, items: [item(1, kind)] }));
  fetchPage.mockRejectedValueOnce(httpError(502));
  const { sleep } = noSleep();
  const read = newTmdbLibraryRead();
  await expect(readTmdbLibrary(read, { fetchPage, sleep })).rejects.toMatchObject({ response: { status: 502 } });
  expect(read.next).toEqual({ kind: "rated_movies", page: 2 });
  expect(countRatings(read)).toBe(1);

  expect(await readTmdbLibrary(read, { fetchPage, sleep })).toBe("done");
  // Page 1 isn't asked again; what it gave is kept.
  expect(calls[0]).toBe("rated_movies:2");
  expect(countRatings(read)).toBe(3);
});

it("stops before the next page once told to, and drops a response that lands after", async () => {
  const { fetchPage } = server({ rated_movies: 5 });
  const { sleep } = noSleep();
  const read = newTmdbLibraryRead();
  let stop = false;
  const outcome = await readTmdbLibrary(read, {
    fetchPage, sleep, shouldStop: () => stop, onProgress: (r) => { if (countRatings(r) === 2) stop = true; },
  });
  expect(outcome).toBe("stopped");
  expect(fetchPage).toHaveBeenCalledTimes(2);

  // Stopped while a page is in flight: its titles are not kept.
  const late = newTmdbLibraryRead();
  let stopLate = false;
  const slow = jest.fn(async (kind: TmdbLibraryKind, page: number) => {
    stopLate = true;
    return { page, totalPages: 1, items: [item(1, kind)] };
  });
  expect(await readTmdbLibrary(late, { fetchPage: slow, sleep, shouldStop: () => stopLate })).toBe("stopped");
  expect(countRatings(late)).toBe(0);
});

it("treats a malformed page as that page alone", async () => {
  const fetchPage = jest.fn(async (_kind: TmdbLibraryKind, page: number) =>
    ({ page, totalPages: "many", items: null }) as unknown as TmdbLibraryPage);
  const { sleep } = noSleep();
  const read = newTmdbLibraryRead();
  expect(await readTmdbLibrary(read, { fetchPage, sleep })).toBe("done");
  expect(fetchPage).toHaveBeenCalledTimes(4);
  expect(countRatings(read) + countWatchlist(read)).toBe(0);
});
