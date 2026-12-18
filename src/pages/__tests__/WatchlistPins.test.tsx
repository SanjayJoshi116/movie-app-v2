import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { TestRouter } from "../../testUtils/TestRouter";
import { useAppContext } from "../../context/useAppContext";
import { useWatchlistContext } from "../../context/WatchlistContext";
import { useWatchedContext } from "../../context/WatchedContext";
import { useToast } from "../../hooks/useToast";
import type { WatchlistEntry } from "../../types";
import WatchlistPage from "../WatchlistPage";

// watchlist-pins: a Pinned band above the grid, in pin order whatever the sort.

jest.mock("../../context/useAppContext", () => ({ useAppContext: jest.fn() }));
jest.mock("../../context/WatchlistContext", () => ({ useWatchlistContext: jest.fn() }));
jest.mock("../../context/WatchedContext", () => ({ useWatchedContext: jest.fn() }));
// WatchlistPage rates through useRateTitle (shared-detail-header); none of these tests rate.
jest.mock("../../hooks/useRateTitle", () => ({ useRateTitle: () => ({ save: async () => undefined, remove: async () => undefined }) }));
jest.mock("../../hooks/useActionIconColor", () => ({ useActionIconColor: () => "#000000" }));
jest.mock("../../components/MarkWatchedModal", () => ({ MarkWatchedModal: () => null }));
jest.mock("../../hooks/useToast", () => {
  const toast = { showSuccess: jest.fn(), showError: jest.fn(), showInfo: jest.fn(), showWarning: jest.fn(), showUndo: jest.fn() };
  return { useToast: () => toast };
});

jest.setTimeout(20_000);

const entry = (id: number, title: string, addedAt: string, pinnedAt: string | null = null, type: "movie" | "tv" = "movie"): WatchlistEntry =>
  ({ id, type, title, posterPath: null, voteAverage: 7, addedAt, pinnedAt });

const entries = [
  entry(1, "Zodiac", "2026-01-05T00:00:00Z", "2026-02-01T00:00:00Z"),
  entry(2, "Alien", "2026-01-04T00:00:00Z"),
  entry(3, "Heat", "2026-01-03T00:00:00Z", "2026-02-03T00:00:00Z"),
  entry(4, "Brazil", "2026-01-02T00:00:00Z"),
  entry(5, "Severance", "2026-01-01T00:00:00Z", "2026-02-02T00:00:00Z", "tv"),
];
const setPinned = jest.fn();

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
  window.scrollTo = jest.fn();
});

beforeEach(() => {
  sessionStorage.clear();
  setPinned.mockReset().mockResolvedValue(undefined);
  (useAppContext as jest.Mock).mockReturnValue({
    watchlist: entries,
    removeFromWatchlist: jest.fn(), clearAllWatchlist: jest.fn(),
    getRating: () => undefined, setRating: jest.fn(), removeRating: jest.fn(),
    isWatched: () => false,
  });
  (useWatchlistContext as jest.Mock).mockReturnValue({
    isLoading: false, hasLoaded: true, error: null, reload: jest.fn(), removeMany: jest.fn(), setPinned,
  });
  (useWatchedContext as jest.Mock).mockReturnValue({ isLoading: false, hasLoaded: true, error: null, add: jest.fn(), remove: jest.fn() });
});

const renderPage = () => render(<TestRouter initialEntries={["/watchlist"]}><WatchlistPage /></TestRouter>);
const band = () => screen.getByRole("region", { name: "Pinned" });
const titlesIn = (el: HTMLElement) => within(el).getAllByText(/^(Zodiac|Alien|Heat|Brazil|Severance)$/).map((n) => n.textContent);

it("shows pinned titles first, newest pin first, and the rest in the grid", () => {
  renderPage();
  expect(titlesIn(band())).toEqual(["Heat", "Severance", "Zodiac"]);
  const all = screen.getAllByText(/^(Zodiac|Alien|Heat|Brazil|Severance)$/).map((n) => n.textContent);
  expect(all).toEqual(["Heat", "Severance", "Zodiac", "Alien", "Brazil"]);
});

it("keeps pin order when sorted by title", () => {
  sessionStorage.setItem("watchlist_sort", "title-asc");
  renderPage();
  expect(titlesIn(band())).toEqual(["Heat", "Severance", "Zodiac"]);
  const all = screen.getAllByText(/^(Zodiac|Alien|Heat|Brazil|Severance)$/).map((n) => n.textContent);
  expect(all.slice(3)).toEqual(["Alien", "Brazil"]);
});

it("applies the type filter to the band", () => {
  sessionStorage.setItem("watchlist_type_filter", "tv");
  renderPage();
  expect(titlesIn(band())).toEqual(["Severance"]);
});

it("pins a title through the button named for it", async () => {
  renderPage();
  fireEvent.click(screen.getByRole("button", { name: "Pin: Alien" }));
  await waitFor(() => expect(setPinned).toHaveBeenCalledWith(2, "movie", true));
  expect(useToast().showSuccess).toHaveBeenCalledWith("Pinned to the top");
  fireEvent.click(within(band()).getByRole("button", { name: "Unpin: Heat" }));
  await waitFor(() => expect(setPinned).toHaveBeenCalledWith(3, "movie", false));
});

it("reports a failed pin", async () => {
  setPinned.mockRejectedValueOnce(new Error("nope"));
  renderPage();
  fireEvent.click(screen.getByRole("button", { name: "Pin: Alien" }));
  await waitFor(() => expect(useToast().showError).toHaveBeenCalledWith("Failed to pin."));
});

// undo-removals: unmarking is instant and offers Undo; removing here asks first, so it doesn't.
it("offers Undo for an unwatch but not for a confirmed removal", async () => {
  const removeFromWatchlist = jest.fn().mockResolvedValue({ id: 2, type: "movie" });
  (useAppContext as jest.Mock).mockReturnValue({
    watchlist: entries, removeFromWatchlist, clearAllWatchlist: jest.fn(), getRating: () => undefined,
    isWatched: (id: number) => id === 2,
  });
  (useWatchedContext as jest.Mock).mockReturnValue({
    isLoading: false, hasLoaded: true, error: null, add: jest.fn(),
    remove: jest.fn().mockResolvedValue({ id: 2, type: "movie" }),
  });
  renderPage();
  fireEvent.click(screen.getByRole("button", { name: "Mark unwatched: Alien" }));
  await waitFor(() => expect(useToast().showUndo).toHaveBeenCalledWith("Removed from watched: Alien", expect.any(String), expect.any(Function)));

  fireEvent.click(screen.getByRole("button", { name: "Remove from watchlist: Alien" }));
  fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
  await waitFor(() => expect(useToast().showSuccess).toHaveBeenCalledWith("Removed from watchlist"));
  expect(useToast().showUndo).toHaveBeenCalledTimes(1);
}, 60_000); // role queries over the whole page are slow in jsdom
