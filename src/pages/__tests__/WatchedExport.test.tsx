import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TestRouter } from "../../testUtils/TestRouter";
import { useAppContext } from "../../context/useAppContext";
import { useWatchedContext } from "../../context/WatchedContext";
import { downloadCSV } from "../../utils/export";
import { downloadLetterboxd } from "../../utils/letterboxdExport";
import type { RatingsMap, WatchedEntry } from "../../types";
import WatchedPage from "../WatchedPage";

// letterboxd-export: the Watched page's Export menu offers this app's CSV and
// the Letterboxd file.

jest.mock("../../context/useAppContext", () => ({ useAppContext: jest.fn() }));
jest.mock("../../context/WatchedContext", () => ({ useWatchedContext: jest.fn() }));
jest.mock("../../components/RateQueuePrompt", () => ({ RateQueuePrompt: () => null }));
jest.mock("../../hooks/useActionIconColor", () => ({ useActionIconColor: () => "inherit" }));
jest.mock("../../utils/export", () => ({ ...jest.requireActual("../../utils/export"), downloadCSV: jest.fn() }));
jest.mock("../../utils/letterboxdExport", () => ({ ...jest.requireActual("../../utils/letterboxdExport"), downloadLetterboxd: jest.fn() }));
jest.mock("../../hooks/useToast", () => {
  const toast = { showSuccess: jest.fn(), showError: jest.fn(), showInfo: jest.fn(), showWarning: jest.fn() };
  return { useToast: () => toast };
});

jest.setTimeout(20_000);

const entry = (over: Partial<WatchedEntry>): WatchedEntry => ({
  id: 550, type: "movie", title: "Fight Club", posterPath: null, voteAverage: 8.4,
  watchedAt: "2026-03-14T12:00:00Z", watchedTz: "", ...over,
});

function setup(watchedList: WatchedEntry[], allRatings: RatingsMap = {}) {
  (useAppContext as jest.Mock).mockReturnValue({
    watchedList, allRatings, removeFromWatched: jest.fn(), clearAllWatched: jest.fn(), getRating: () => null,
  });
  (useWatchedContext as jest.Mock).mockReturnValue({
    isLoading: false, hasLoaded: true, error: null, reload: jest.fn(), removeMany: jest.fn(),
  });
  render(<TestRouter initialEntries={["/watched"]}><WatchedPage /></TestRouter>);
}

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
  window.scrollTo = jest.fn();
});

afterEach(() => { jest.clearAllMocks(); sessionStorage.clear(); });

it("offers this app's CSV and the Letterboxd file", async () => {
  const ratings: RatingsMap = {
    "movie-550": { id: 550, type: "movie", title: "Fight Club", userRating: 8.5, review: "", ratedAt: "2026-03-15T00:00:00Z" },
  };
  const list = [entry({})];
  setup(list, ratings);

  fireEvent.click(screen.getByRole("button", { name: /Export/ }));
  fireEvent.click(await screen.findByText("CSV (this app)"));
  expect(downloadCSV).toHaveBeenCalledWith(expect.any(Array), "watched.csv");

  fireEvent.click(screen.getByRole("button", { name: /Export/ }));
  fireEvent.click(await screen.findByText("Letterboxd (movies)"));
  await waitFor(() => expect(downloadLetterboxd).toHaveBeenCalledWith(list, ratings, []));
});

it("disables the Letterboxd entry when there's no movie to export", async () => {
  setup([entry({ id: 1396, type: "tv", title: "Breaking Bad" })]);
  fireEvent.click(screen.getByRole("button", { name: /Export/ }));
  expect(await screen.findByRole("menuitem", { name: "Letterboxd (movies)" })).toHaveAttribute("aria-disabled", "true");
});
