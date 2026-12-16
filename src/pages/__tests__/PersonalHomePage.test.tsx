import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useAppContext } from "../../context/useAppContext";
import { useWatchedContext } from "../../context/WatchedContext";
import { useWatchlistContext } from "../../context/WatchlistContext";
import { useRatingsContext } from "../../context/RatingsContext";
import { useNotifications } from "../../hooks/useNotifications";
import { fetchForYouRecommendations, fetchUpNext, type UpNextItem } from "../../api/userApi";
import type { RatingsMap, WatchedEntry, WatchlistEntry } from "../../types";
import PersonalHomePage, { watchlistPicks } from "../PersonalHomePage";

// personal-home: the personal-home spec's strips, their show/hide rules, and
// a failing strip beside working ones.

let mockGeneration = 1;
jest.mock("../../api/userApi", () => ({
  currentSessionGeneration: () => mockGeneration,
  isCurrentSession: (gen: number) => gen === mockGeneration,
  fetchUpNext: jest.fn(),
  fetchForYouRecommendations: jest.fn(),
}));
jest.mock("../../context/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../context/useAppContext", () => ({ useAppContext: jest.fn() }));
jest.mock("../../context/WatchedContext", () => ({ useWatchedContext: jest.fn() }));
jest.mock("../../context/WatchlistContext", () => ({ useWatchlistContext: jest.fn() }));
jest.mock("../../context/RatingsContext", () => ({ useRatingsContext: jest.fn() }));
jest.mock("../../hooks/useNotifications", () => ({ useNotifications: jest.fn() }));

const mockUpNext = fetchUpNext as jest.Mock;
const mockForYou = fetchForYouRecommendations as jest.Mock;

const inProgress = (over: Partial<UpNextItem> = {}): UpNextItem => ({
  id: 95396, title: "Severance", posterPath: "/sev.jpg", season: 2, episode: 5, updatedAt: "2026-12-01T00:00:00Z",
  status: "behind", behind: 4, next: null, ended: false, ...over,
});
const upNext = (...items: UpNextItem[]) => ({ data: { items, pending: 0 } });

// Watches logged in the device's zone (blank), so "today" and their day agree.
const watched = (id: number, type: "movie" | "tv", watchedAt: string, title = `W${id}`): WatchedEntry => ({
  id, type, title, posterPath: null, voteAverage: 0, watchedAt, watchedTz: "",
});
/** Noon today, `n` years back, in the device's zone. */
const yearsAgo = (n: number) => {
  const now = new Date();
  return new Date(now.getFullYear() - n, now.getMonth(), now.getDate(), 12).toISOString();
};
/** A day that is never today's month and day. */
const LAST_YEAR_OTHER_DAY = (() => {
  const now = new Date();
  return new Date(now.getFullYear() - 1, now.getMonth(), now.getDate() === 15 ? 16 : 15, 12).toISOString();
})();
const listed = (id: number, addedAt: string, pinnedAt: string | null = null): WatchlistEntry => ({
  id, type: "movie", title: `L${id}`, posterPath: null, voteAverage: 0, addedAt, pinnedAt,
});

const READY_REC = {
  status: "ready", detailsPending: 0, tmdbBudgetSpent: false, seedCount: 3,
  sections: [
    { key: "empty", label: "Nothing", items: [] },
    { key: "for-you", label: "Picked for you", items: [{ id: 27205, type: "movie", title: "Inception", posterPath: null, voteAverage: 8.4 }] },
  ],
};

function setup({
  watchedList = [] as WatchedEntry[], watchlist = [] as WatchlistEntry[], ratings = {} as RatingsMap,
  news = [] as unknown[], loading = false,
} = {}) {
  (useAuth as jest.Mock).mockReturnValue({ user: { id: 1, username: "sam", first_name: "" } });
  (useAppContext as jest.Mock).mockReturnValue({
    watchedList, watchlist,
    isWatched: (id: number, type: string) => watchedList.some((w) => w.id === id && w.type === type),
  });
  const state = { hasLoaded: !loading, isLoading: loading };
  (useWatchedContext as jest.Mock).mockReturnValue(state);
  (useWatchlistContext as jest.Mock).mockReturnValue(state);
  (useRatingsContext as jest.Mock).mockReturnValue({ ...state, ratings });
  (useNotifications as jest.Mock).mockReturnValue({ items: news });
  return render(<MemoryRouter initialEntries={["/home"]}><PersonalHomePage /></MemoryRouter>);
}

beforeEach(() => {
  mockGeneration = 1;
  mockUpNext.mockResolvedValue(upNext());
  mockForYou.mockResolvedValue({ data: READY_REC });
});

afterEach(() => jest.clearAllMocks());

const strip = (name: string) => screen.findByRole("region", { name });

it("shows a show in progress with its episode and what has aired, linking to its season", async () => {
  mockUpNext.mockResolvedValue(upNext(inProgress()));
  setup({ watchedList: [watched(1, "movie", LAST_YEAR_OTHER_DAY)] });
  const row = await strip("Continue watching");
  const link = await within(row).findByRole("link", { name: "Severance, S2 E5, 4 more aired" });
  expect(link).toHaveAttribute("href", "/tv/95396?season=2");
  expect(within(row).getByRole("link", { name: "See all" })).toHaveAttribute("href", "/up-next");
  expect(mockUpNext).toHaveBeenCalledWith(6);
});

it("hides Continue watching when no show is in progress", async () => {
  setup({ watchedList: [watched(1396, "tv", LAST_YEAR_OTHER_DAY)] });
  await strip("For You: Picked for you");
  await waitFor(() => expect(screen.queryByRole("region", { name: "Continue watching" })).not.toBeInTheDocument());
});

it("lists a show by number, without a status, when its details are missing", async () => {
  mockUpNext.mockResolvedValue(upNext(inProgress({
    id: 42, title: "", posterPath: null, season: 1, episode: 3, status: "unchecked", behind: null,
  })));
  setup({ watchedList: [watched(1, "movie", LAST_YEAR_OTHER_DAY)] });
  const row = await strip("Continue watching");
  expect(await within(row).findByRole("link", { name: "Untitled (#42), S1 E3" })).toBeInTheDocument();
});

it("shows To rate only while watched titles wait for a rating", async () => {
  const w = watched(5, "movie", LAST_YEAR_OTHER_DAY);
  const { unmount } = setup({ watchedList: [w] });
  expect(await screen.findByRole("link", { name: "Rate them" })).toHaveAttribute("href", "/watched/rate");
  unmount();
  setup({
    watchedList: [w],
    ratings: { "movie-5": { id: 5, type: "movie", title: "W5", userRating: 8, review: "", ratedAt: "2026-01-02T00:00:00Z" } },
  });
  await strip("For You: Picked for you");
  expect(screen.queryByRole("region", { name: "To rate" })).not.toBeInTheDocument();
});

it("lists pinned watchlist titles first, then the newest", () => {
  const picks = watchlistPicks([
    listed(1, "2026-01-01T00:00:00Z"),
    listed(2, "2026-03-01T00:00:00Z"),
    listed(3, "2025-01-01T00:00:00Z", "2026-02-01T00:00:00Z"),
    listed(4, "2025-01-01T00:00:00Z", "2026-04-01T00:00:00Z"),
  ]);
  expect(picks.map((p) => p.id)).toEqual([4, 3, 2, 1]);
});

it("lists On this day with how long ago", async () => {
  setup({ watchedList: [watched(949, "movie", yearsAgo(3), "Heat")] });
  const row = await strip("On this day");
  expect(within(row).getByRole("link", { name: "Heat, 3 years ago" })).toBeInTheDocument();
});

it("shows the bell's items without a request of its own", async () => {
  setup({
    watchedList: [watched(1, "movie", LAST_YEAR_OTHER_DAY)],
    news: [{ kind: "release", id: 7, type: "movie", title: "New one", posterPath: null, releaseDate: "", personName: "Ava", role: "", isUnread: true }],
  });
  const row = await strip("New for you");
  expect(within(row).getByRole("link", { name: "New one, Ava" })).toHaveAttribute("href", "/movie/7");
});

it("keeps the other strips when For You fails, and retries it", async () => {
  mockForYou.mockRejectedValueOnce(new Error("offline"));
  setup({ watchedList: [watched(949, "movie", yearsAgo(3), "Heat")] });
  expect(await screen.findByText("Couldn't load For You")).toBeInTheDocument();
  expect(screen.getByRole("region", { name: "On this day" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Retry/ }));
  expect(await strip("For You: Picked for you")).toBeInTheDocument();
});

it("hides For You while recommendations are pending", async () => {
  mockForYou.mockResolvedValue({ data: { ...READY_REC, status: "pending", sections: [] } });
  setup({ watchedList: [watched(949, "movie", yearsAgo(3), "Heat")] });
  await strip("On this day");
  await new Promise((r) => setTimeout(r, 0));
  expect(screen.queryByRole("region", { name: /For You/ })).not.toBeInTheDocument();
  expect(mockForYou).toHaveBeenCalledTimes(1);
});

it("drops a Continue watching answer that lands after sign-out", async () => {
  let resolve!: (v: unknown) => void;
  mockUpNext.mockReturnValue(new Promise((r) => { resolve = r; }));
  setup({ watchedList: [watched(1, "movie", LAST_YEAR_OTHER_DAY)] });
  mockGeneration += 1;
  resolve(upNext(inProgress()));
  await new Promise((r) => setTimeout(r, 0));
  expect(screen.queryByRole("link", { name: /Severance/ })).not.toBeInTheDocument();
});

it("offers ways to start on a new account, with no strip and no For You request", async () => {
  setup();
  expect(screen.getByRole("link", { name: /Rate a few titles/ })).toHaveAttribute("href", "/welcome");
  expect(screen.getByRole("link", { name: "Browse movies" })).toHaveAttribute("href", "/movies");
  await waitFor(() => expect(mockUpNext).toHaveBeenCalled());
  // Continue watching shows its skeleton until the empty answer lands, then hides.
  await waitFor(() => expect(screen.queryByRole("region")).not.toBeInTheDocument());
  expect(mockForYou).not.toHaveBeenCalled();
});

it("still continues tracked shows when the library is otherwise empty", async () => {
  mockUpNext.mockResolvedValue(upNext(inProgress()));
  setup();
  const row = await strip("Continue watching");
  expect(await within(row).findByRole("link", { name: "Severance, S2 E5, 4 more aired" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /Rate a few titles/ })).toBeInTheDocument();
});

it("waits for the library before showing anything", () => {
  setup({ loading: true });
  expect(screen.queryByRole("region")).not.toBeInTheDocument();
  expect(mockForYou).not.toHaveBeenCalled();
});

it("a failed library load shows the error with Retry, never empty strips", async () => {
  (useAuth as jest.Mock).mockReturnValue({ user: { id: 1, username: "sam", first_name: "" } });
  (useAppContext as jest.Mock).mockReturnValue({ watchedList: [], watchlist: [], isWatched: () => false });
  const reloadWatched = jest.fn().mockResolvedValue(undefined);
  const reloadOther = jest.fn().mockResolvedValue(undefined);
  (useWatchedContext as jest.Mock).mockReturnValue({ hasLoaded: false, isLoading: false, reload: reloadWatched });
  (useWatchlistContext as jest.Mock).mockReturnValue({ hasLoaded: true, isLoading: false, reload: reloadOther });
  (useRatingsContext as jest.Mock).mockReturnValue({ hasLoaded: true, isLoading: false, reload: reloadOther, ratings: {} });
  (useNotifications as jest.Mock).mockReturnValue({ items: [] });
  render(<MemoryRouter initialEntries={["/home"]}><PersonalHomePage /></MemoryRouter>);

  expect(screen.getByText("Couldn't load your library")).toBeInTheDocument();
  expect(screen.queryByRole("region", { name: "For you" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Retry/ }));
  expect(reloadWatched).toHaveBeenCalledTimes(1);
  expect(reloadOther).not.toHaveBeenCalled();
  // No strip request for a library that never loaded.
  await waitFor(() => expect(mockForYou).not.toHaveBeenCalled());
});
