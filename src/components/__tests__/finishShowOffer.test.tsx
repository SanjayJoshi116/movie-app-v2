import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { TestRouter } from "../../testUtils/TestRouter";
import TVShowDetails from "../TVShowDetails";
import type { TMDBTVDetail } from "../../types";

// finish-show-prompt: reaching the last aired episode of an ended show offers
// Mark as watched, through the page's one Mark as Watched dialog.

jest.setTimeout(30_000);

const mockApp = { isInWatchlist: jest.fn(), getRating: jest.fn(), setRating: jest.fn(), removeRating: jest.fn() };
// Rating writes go through useRateTitle, which reads the ratings context.
jest.mock("../../context/RatingsContext", () => ({
  useRatingsContext: () => ({ get: mockApp.getRating, set: mockApp.setRating, remove: mockApp.removeRating }),
}));
jest.mock("../../context/WatchlistContext", () => ({
  useWatchlistContext: () => ({ isIn: mockApp.isInWatchlist, add: jest.fn(), remove: jest.fn() }),
  WatchlistContext: jest.requireActual("react").createContext(null),
}));
const mockWatched = { watchedList: [], isWatched: jest.fn(), hasLoaded: true, add: jest.fn(), remove: jest.fn() };
jest.mock("../../context/WatchedContext", () => ({
  useWatchedContext: () => mockWatched,
  WatchedContext: jest.requireActual("react").createContext(null),
}));
const mockToast = { showSuccess: jest.fn(), showError: jest.fn() };
jest.mock("../../hooks/useToast", () => ({ useToast: () => mockToast }));
const mockEpisodes = {
  progress: null as null | { season: number; episode: number },
  loading: false, error: null as unknown, retry: jest.fn(), busy: false, update: jest.fn(), clear: jest.fn(),
};
jest.mock("../../hooks/useEpisodeProgress", () => ({ useEpisodeProgress: () => mockEpisodes }));
jest.mock("../../hooks/useActionIconColor", () => ({ useActionIconColor: () => "black" }));
jest.mock("../../hooks/useRegion", () => ({ useRegion: () => "US" }));
jest.mock("../EpisodeGuide", () => () => null);
jest.mock("../WatchProviders", () => ({ WatchProviders: () => null }));
jest.mock("../MediaCardGrid", () => ({ MediaCardGrid: () => null }));
jest.mock("../ReviewsSection", () => ({ ReviewsSection: () => null }));
jest.mock("../TrailerEmbed", () => ({ TrailerEmbed: () => null }));
jest.mock("../AddToListModal", () => ({ AddToListModal: () => null }));
// A stand-in dialog: Save confirms with empty details, Cancel cancels.
jest.mock("../MarkWatchedModal", () => ({
  MarkWatchedModal: ({ open, onConfirm, onCancel }: {
    open: boolean; onConfirm: (d: object) => Promise<void>; onCancel: () => void;
  }) => open ? (
    <div role="dialog" aria-label="Mark as Watched">
      <button onClick={() => { onConfirm({}).catch(() => {}); }}>Save watch</button>
      <button onClick={onCancel}>Cancel watch</button>
    </div>
  ) : null,
}));

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

let watchedNow = false;
beforeEach(() => {
  jest.clearAllMocks();
  watchedNow = false;
  mockWatched.hasLoaded = true;
  mockApp.isInWatchlist.mockReturnValue(false);
  mockApp.getRating.mockReturnValue(undefined);
  mockWatched.isWatched.mockImplementation(() => watchedNow);
  mockWatched.add.mockImplementation(async () => { watchedNow = true; });
  mockEpisodes.progress = null;
  mockEpisodes.loading = false;
  mockEpisodes.error = null;
  mockEpisodes.update.mockResolvedValue(undefined);
});

const showWith = (status: string, extra: object = {}) => ({
  id: 1396, name: "Show", poster_path: null, backdrop_path: null, vote_average: 8, genres: [], overview: "",
  number_of_seasons: 5, status,
  seasons: [{ season_number: 5, episode_count: 16 }],
  last_episode_to_air: { season_number: 5, episode_number: 16, runtime: 47 },
  ...extra,
}) as unknown as TMDBTVDetail;

const OFFER = /You've reached the final episode/;
const page = (status = "Ended", extra: object = {}) => <TestRouter><TVShowDetails tvShow={showWith(status, extra)} /></TestRouter>;
const renderShow = (status = "Ended", extra: object = {}) => render(page(status, extra));

describe("finish-show offer", () => {
  it("appears after Next Episode reaches the final episode", async () => {
    mockEpisodes.progress = { season: 5, episode: 15 };
    mockEpisodes.update.mockImplementation(async (season: number, episode: number) => {
      mockEpisodes.progress = { season, episode };
    });
    const view = renderShow();
    expect(screen.queryByText(OFFER)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Next Episode/ }));
    await waitFor(() => expect(mockEpisodes.update).toHaveBeenCalledWith(5, 16));
    view.rerender(page());
    expect(screen.getByText(OFFER)).toBeInTheDocument();
  });

  it("appears on opening a show already at its final episode", () => {
    mockEpisodes.progress = { season: 5, episode: 16 };
    renderShow("Canceled");
    expect(screen.getByText(OFFER)).toBeInTheDocument();
  });

  it("not for a show still airing", () => {
    mockEpisodes.progress = { season: 5, episode: 16 };
    renderShow("Returning Series");
    expect(screen.queryByText(OFFER)).toBeNull();
  });

  it("not when the show is already watched", () => {
    watchedNow = true;
    mockEpisodes.progress = { season: 5, episode: 16 };
    renderShow();
    expect(screen.queryByText(OFFER)).toBeNull();
  });

  it("not until the watched history has loaded (watched is unknown before)", () => {
    mockWatched.hasLoaded = false;
    mockEpisodes.progress = { season: 5, episode: 16 };
    const view = renderShow();
    expect(screen.queryByText(OFFER)).toBeNull();

    mockWatched.hasLoaded = true;
    view.rerender(page());
    expect(screen.getByText(OFFER)).toBeInTheDocument();
  });

  it("not while progress loads or after it failed", () => {
    mockEpisodes.progress = { season: 5, episode: 16 };
    mockEpisodes.loading = true;
    const view = renderShow();
    expect(screen.queryByText(OFFER)).toBeNull();

    mockEpisodes.loading = false;
    mockEpisodes.error = new Error("boom");
    view.rerender(page());
    expect(screen.queryByText(OFFER)).toBeNull();
  });

  it("Mark as watched opens the dialog; a save marks it and the offer goes", async () => {
    mockEpisodes.progress = { season: 5, episode: 16 };
    const view = renderShow();
    fireEvent.click(within(screen.getByRole("alert")).getByRole("button", { name: "Mark as watched" }));
    fireEvent.click(screen.getByRole("button", { name: "Save watch" }));
    await act(() => Promise.resolve());

    expect(mockWatched.add).toHaveBeenCalledWith(expect.objectContaining({ id: 1396, type: "tv" }));
    view.rerender(page());
    expect(screen.queryByText(OFFER)).toBeNull();
    expect(mockEpisodes.update).not.toHaveBeenCalled();
    expect(mockEpisodes.clear).not.toHaveBeenCalled();
  });

  it("cancelling the dialog leaves the show unwatched and the offer up", () => {
    mockEpisodes.progress = { season: 5, episode: 16 };
    renderShow();
    fireEvent.click(within(screen.getByRole("alert")).getByRole("button", { name: "Mark as watched" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel watch" }));
    expect(mockWatched.add).not.toHaveBeenCalled();
    expect(screen.getByText(OFFER)).toBeInTheDocument();
  });

  it("stays gone after Not now", () => {
    mockEpisodes.progress = { season: 5, episode: 16 };
    const view = renderShow();
    fireEvent.click(screen.getByRole("button", { name: "Not now" }));
    expect(screen.queryByText(OFFER)).toBeNull();
    view.rerender(page());
    expect(screen.queryByText(OFFER)).toBeNull();
  });
});

describe("TV page edge cases from TMDB data", () => {
  it("a next episode with no air date yet renders the page without the row", () => {
    renderShow("Returning Series", { next_episode_to_air: { season_number: 6, episode_number: 1, air_date: null } });
    expect(screen.getByText("Status")).toBeInTheDocument();
    expect(screen.queryByText("Next Episode")).toBeNull();
  });

  it("the season stepper never goes below 1 when TMDB lists no seasons", () => {
    renderShow("Returning Series", { number_of_seasons: 0, seasons: [] });
    fireEvent.click(screen.getByRole("button", { name: /Track episode progress/ }));
    fireEvent.click(screen.getByRole("button", { name: "Next season" }));
    fireEvent.click(screen.getByRole("button", { name: "Next season" }));
    // S3 after two steps from S1: an unknown count (0) no longer caps it at 0.
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("/?")).toBeInTheDocument();
  });
});
