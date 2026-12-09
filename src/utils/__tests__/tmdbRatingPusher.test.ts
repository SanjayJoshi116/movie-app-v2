import { newPushRun, pushRatings, ratingsToPush, type PushTitle } from "../tmdbRatingPusher";
import type { TmdbLibraryItem } from "../../api/userApi";
import type { RatingEntry } from "../../types";

const rating = (id: number, userRating: number, type: "movie" | "tv" = "movie"): RatingEntry => ({
  id, type, title: `T${id}`, userRating, review: "", ratedAt: "2026-01-01T00:00:00Z",
});
const tmdb = (mediaId: number, userRating: number, mediaType: "movie" | "tv" = "movie"): TmdbLibraryItem => ({
  mediaId, mediaType, title: "", posterPath: null, voteAverage: null, userRating,
});

const axiosError = (status: number, headers: Record<string, string> = {}) =>
  Object.assign(new Error(String(status)), { isAxiosError: true, response: { status, headers } });

describe("ratingsToPush", () => {
  it("sends titles TMDB lacks or rates differently, never TMDB-only ones", () => {
    const app = [rating(1, 8), rating(2, 7), rating(3, 6), rating(3, 5, "tv")];
    const onTmdb = [tmdb(1, 8), tmdb(2, 6), tmdb(9, 10), tmdb(3, 5)];
    expect(ratingsToPush(app, onTmdb)).toEqual([
      { mediaId: 2, mediaType: "movie" },
      { mediaId: 3, mediaType: "movie" },
      { mediaId: 3, mediaType: "tv" },
    ]);
  });

  it("is empty when everything is in sync", () => {
    expect(ratingsToPush([rating(1, 8)], [tmdb(1, 8)])).toEqual([]);
  });
});

const titles: PushTitle[] = [1, 2, 3, 4, 5].map((mediaId) => ({ mediaId, mediaType: "movie" }));

describe("pushRatings", () => {
  it("sends two titles per request, a second apart, and adds up the counts", async () => {
    const push = jest.fn(async (items: PushTitle[]) => ({ sent: items.length, skipped: 0, failed: 0 }));
    const sleep = jest.fn(async () => {});
    const run = newPushRun(titles);
    expect(await pushRatings(run, { push, sleep })).toBe("done");
    expect(push.mock.calls.map(([items]) => items.map((i) => i.mediaId))).toEqual([[1, 2], [3, 4], [5]]);
    expect(sleep.mock.calls).toEqual([[1000], [1000]]);
    expect(run.counts).toEqual({ sent: 5, skipped: 0, failed: 0 });
  });

  it("waits out a 429 and resends the same titles", async () => {
    const push = jest.fn()
      .mockRejectedValueOnce(axiosError(429, { "retry-after": "20" }))
      .mockResolvedValue({ sent: 2, skipped: 0, failed: 0 });
    const sleep = jest.fn(async () => {});
    const run = newPushRun(titles.slice(0, 2));
    await pushRatings(run, { push, sleep });
    expect(sleep).toHaveBeenCalledWith(20_000);
    expect(push.mock.calls[0][0]).toEqual(push.mock.calls[1][0]);
    expect(run.counts.sent).toBe(2);
  });

  it("stops on a 409", async () => {
    const push = jest.fn()
      .mockResolvedValueOnce({ sent: 2, skipped: 0, failed: 0 })
      .mockRejectedValueOnce(axiosError(409));
    const run = newPushRun(titles);
    expect(await pushRatings(run, { push, sleep: async () => {} })).toBe("refused");
    expect(push).toHaveBeenCalledTimes(2);
    expect(run.next).toBe(2);
  });

  it("counts what a 409 says was sent before the refusal and resumes after it", async () => {
    const refused = Object.assign(axiosError(409), {
      response: { status: 409, headers: {}, data: { error: "x", sent: 1, skipped: 0, failed: 0 } },
    });
    const push = jest.fn()
      .mockRejectedValueOnce(refused)
      .mockResolvedValue({ sent: 2, skipped: 0, failed: 0 });
    const run = newPushRun(titles);
    expect(await pushRatings(run, { push, sleep: async () => {} })).toBe("refused");
    expect(run.counts).toEqual({ sent: 1, skipped: 0, failed: 0 });
    expect(run.next).toBe(1);
    await pushRatings(run, { push, sleep: async () => {} });
    expect(push.mock.calls[1][0].map((i: PushTitle) => i.mediaId)).toEqual([2, 3]);
  });

  it("counts a failed request's titles and goes on", async () => {
    const push = jest.fn()
      .mockRejectedValueOnce(axiosError(502))
      .mockResolvedValue({ sent: 1, skipped: 1, failed: 0 });
    const run = newPushRun(titles.slice(0, 4));
    expect(await pushRatings(run, { push, sleep: async () => {} })).toBe("done");
    expect(run.counts).toEqual({ sent: 1, skipped: 1, failed: 2 });
  });

  it("sends nothing more once told to stop", async () => {
    let stop = false;
    const push = jest.fn(async () => { stop = true; return { sent: 2, skipped: 0, failed: 0 }; });
    const run = newPushRun(titles);
    expect(await pushRatings(run, { push, shouldStop: () => stop, sleep: async () => {} })).toBe("stopped");
    expect(push).toHaveBeenCalledTimes(1);
  });

  it("rejects after too many 429s, keeping its place", async () => {
    const push = jest.fn().mockRejectedValue(axiosError(429, { "retry-after": "1" }));
    const run = newPushRun(titles);
    await expect(pushRatings(run, { push, sleep: async () => {} })).rejects.toThrow("429");
    expect(run.next).toBe(0);
  });
});
