import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AxiosError, AxiosHeaders } from "axios";
import userApi, { bindSessionUser } from "../../api/userApi";
import TmdbPushModal from "../TmdbPushModal";
import type { RatingsMap } from "../../types";

// tmdb-rating-push: read TMDB's ratings, offer only what differs, send it two
// titles per request.

jest.setTimeout(30_000);
const SLOW = { timeout: 10_000 };

const mockToast = { showSuccess: jest.fn(), showError: jest.fn(), showInfo: jest.fn() };
jest.mock("../../hooks/useToast", () => ({ useToast: () => mockToast }));
const mockRatings: { ratings: RatingsMap; hasLoaded: boolean } = { ratings: {}, hasLoaded: true };
jest.mock("../../context/RatingsContext", () => ({ useRatingsContext: () => mockRatings }));
// The real reader and pusher, without their one-second waits.
const mockWaits: number[] = [];
jest.mock("../../utils/tmdbLibraryReader", () => {
  const actual = jest.requireActual("../../utils/tmdbLibraryReader");
  return {
    ...actual,
    readTmdbLibrary: (read: unknown, options: object) =>
      actual.readTmdbLibrary(read, { ...options, sleep: async () => {} }),
  };
});
jest.mock("../../utils/tmdbRatingPusher", () => {
  const actual = jest.requireActual("../../utils/tmdbRatingPusher");
  return {
    ...actual,
    pushRatings: (run: unknown, options: object) =>
      actual.pushRatings(run, { ...options, sleep: async (ms: number) => { mockWaits.push(ms); } }),
  };
});

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

function httpError(status: number, retryAfter?: string): AxiosError {
  const headers = new AxiosHeaders(retryAfter === undefined ? {} : { "retry-after": retryAfter });
  return new AxiosError("failed", undefined, undefined, undefined, {
    status, statusText: "", headers, config: { headers: new AxiosHeaders() }, data: {},
  });
}

const appRating = (id: number, userRating: number) => ({
  id, type: "movie" as const, title: `T${id}`, userRating, review: "", ratedAt: "2026-01-01T00:00:00Z",
});
const tmdbRated = (mediaId: number, userRating: number) => ({
  mediaId, mediaType: "movie", title: `T${mediaId}`, posterPath: null, voteAverage: 7, userRating,
});

let get: jest.SpyInstance;
let post: jest.SpyInstance;
const pushed = () => post.mock.calls.map(([, body]) => (body as { items: { mediaId: number }[] }).items.map((i) => i.mediaId));

beforeEach(() => {
  jest.clearAllMocks();
  mockWaits.length = 0;
  bindSessionUser(1);
  mockRatings.hasLoaded = true;
  // The app rates 1-4; TMDB has 1 the same, 2 differently, and 9 only there.
  mockRatings.ratings = Object.fromEntries([appRating(1, 8), appRating(2, 6), appRating(3, 7), appRating(4, 5)]
    .map((r) => [`movie-${r.id}`, r]));
  get = jest.spyOn(userApi, "get").mockImplementation(async (_url, config) => {
    const { kind, page } = (config as { params: { kind: string; page: number } }).params;
    const items = kind === "rated_movies" ? [tmdbRated(1, 8), tmdbRated(2, 9), tmdbRated(9, 10)] : [];
    return { data: { page, totalPages: 1, items } } as never;
  });
  post = jest.spyOn(userApi, "post").mockImplementation(async (_url, body) => (
    { data: { sent: (body as { items: unknown[] }).items.length, skipped: 0, failed: 0 } } as never
  ));
});

afterEach(() => {
  get.mockRestore();
  post.mockRestore();
});

function renderModal() {
  const onClose = jest.fn();
  const onConnectionRefused = jest.fn();
  render(<TmdbPushModal open onClose={onClose} onConnectionRefused={onConnectionRefused} />);
  return { onClose, onConnectionRefused };
}

async function checkAndSend(count: number) {
  fireEvent.click(screen.getByRole("button", { name: "Check my TMDB ratings" }));
  fireEvent.click(await screen.findByRole("button", { name: `Send ${count} ratings` }, SLOW));
}

it("reads only the rated kinds and sends what TMDB lacks or holds differently", async () => {
  const { onClose } = renderModal();
  await checkAndSend(3);
  await waitFor(() => expect(mockToast.showSuccess).toHaveBeenCalledWith("Ratings sent to TMDB: 3 sent."), SLOW);
  expect(get.mock.calls.map(([, c]) => c.params.kind)).toEqual(["rated_movies", "rated_tv"]);
  expect(pushed()).toEqual([[2, 3], [4]]);
  expect(onClose).toHaveBeenCalled();
});

it("says the ratings are in sync and sends nothing", async () => {
  mockRatings.ratings = { "movie-1": appRating(1, 8) };
  renderModal();
  fireEvent.click(screen.getByRole("button", { name: "Check my TMDB ratings" }));
  expect(await screen.findByText(/already in sync/, undefined, SLOW)).toBeInTheDocument();
  expect(post).not.toHaveBeenCalled();
});

it("waits out a 429 and resends the same titles", async () => {
  post.mockRejectedValueOnce(httpError(429, "20"));
  renderModal();
  await checkAndSend(3);
  await waitFor(() => expect(mockToast.showSuccess).toHaveBeenCalled(), SLOW);
  expect(mockWaits).toContain(20_000);
  expect(pushed()).toEqual([[2, 3], [2, 3], [4]]);
});

it("stops on a 409 and asks for a reconnect", async () => {
  post.mockRejectedValueOnce(httpError(409));
  const { onConnectionRefused } = renderModal();
  await checkAndSend(3);
  expect(await screen.findByText(/needs reconnecting/, undefined, SLOW)).toBeInTheDocument();
  expect(onConnectionRefused).toHaveBeenCalled();
  expect(pushed()).toEqual([[2, 3]]);
  expect(screen.queryByRole("button", { name: "Resume" })).not.toBeInTheDocument();
});

it("ends silently when the session ends mid-run", async () => {
  post.mockImplementationOnce(async () => {
    bindSessionUser(null); // signed out
    return { data: { sent: 2, skipped: 0, failed: 0 } } as never;
  });
  renderModal();
  await checkAndSend(3);
  await waitFor(() => expect(post).toHaveBeenCalledTimes(1), SLOW);
  await new Promise((r) => setTimeout(r, 50));
  expect(post).toHaveBeenCalledTimes(1);
  expect(mockToast.showSuccess).not.toHaveBeenCalled();
  expect(mockToast.showError).not.toHaveBeenCalled();
});
