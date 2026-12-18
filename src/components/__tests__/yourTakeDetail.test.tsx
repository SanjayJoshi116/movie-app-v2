import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useSyncExternalStore } from "react";
import { TestRouter } from "../../testUtils/TestRouter";
import MovieDetails from "../MovieDetails";
import type { RatingEntry, TMDBMovieDetail } from "../../types";

// your-take-card: the card on a real detail page follows saves and removals
// made through the page's own rating dialog, with no reload.

jest.setTimeout(30_000);

// A tiny ratings store, so a save re-renders the page like the real context.
let mockRating: RatingEntry | null = null;
const mockListeners = new Set<() => void>();
const mockStore = {
  subscribe: (l: () => void) => { mockListeners.add(l); return () => { mockListeners.delete(l); }; },
  get: () => mockRating,
  put: (r: RatingEntry | null) => { mockRating = r; mockListeners.forEach((l) => l()); },
};
const mockSet = jest.fn();
const mockRemove = jest.fn();
jest.mock("../../context/RatingsContext", () => ({
  useRatingsContext: () => ({ get: () => mockRating, set: mockSet, remove: mockRemove }),
}));
jest.mock("../../context/WatchlistContext", () => ({
  useWatchlistContext: () => ({ isIn: () => false, add: jest.fn(), remove: jest.fn() }),
  WatchlistContext: jest.requireActual("react").createContext(null),
}));
jest.mock("../../context/WatchedContext", () => ({
  useWatchedContext: () => ({ isWatched: () => false, add: jest.fn(), remove: jest.fn() }),
  WatchedContext: jest.requireActual("react").createContext(null),
}));
jest.mock("../../hooks/useToast", () => ({ useToast: () => ({ showSuccess: jest.fn(), showError: jest.fn() }) }));
jest.mock("../../hooks/useActionIconColor", () => ({ useActionIconColor: () => "black" }));
jest.mock("../../hooks/useRegion", () => ({ useRegion: () => "US" }));
jest.mock("../WatchProviders", () => ({ WatchProviders: () => null }));
jest.mock("../MediaCardGrid", () => ({ MediaCardGrid: () => null }));
jest.mock("../TrailerEmbed", () => ({ TrailerEmbed: () => null }));
jest.mock("../MarkWatchedModal", () => ({ MarkWatchedModal: () => null }));
jest.mock("../AddToListModal", () => ({ AddToListModal: () => null }));
// A stand-in rating dialog that calls onSave/onRemove like the real one.
jest.mock("../watchlist/RatingModal", () => ({
  RatingModal: ({ onSave, onRemove, onClose }: {
    onSave: (r: number, rev: string) => Promise<void>; onRemove?: () => Promise<void>; onClose: () => void;
  }) => (
    <div role="dialog" aria-label="Rate">
      <button onClick={() => { onSave(7, "Changed my mind.").then(onClose, () => {}); }}>Save 7</button>
      {onRemove && <button onClick={() => { onRemove().then(onClose, () => {}); }}>Remove</button>}
    </div>
  ),
}));

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

const movie = {
  id: 550, title: "Fight Club", poster_path: null, backdrop_path: null, vote_average: 8.4, genres: [],
  overview: "", release_date: "1999-10-15", credits: { cast: [], crew: [] }, reviews: [],
} as unknown as TMDBMovieDetail;

const stored = (userRating: number, review: string): RatingEntry => ({
  id: 550, type: "movie", title: "Fight Club", userRating, review, ratedAt: "2026-10-06T12:00:00Z",
});

beforeEach(() => {
  mockRating = stored(9, "A classic.");
  mockSet.mockImplementation(async (_id: number, _t: string, _title: string, score: number, review: string) => {
    mockStore.put(stored(score, review));
  });
  mockRemove.mockImplementation(async () => { mockStore.put(null); });
});

// Re-renders the page whenever the store changes, as the real context would.
function Page() {
  useSyncExternalStore(mockStore.subscribe, mockStore.get);
  return <TestRouter><MovieDetails movie={movie as never} /></TestRouter>;
}

function renderPage() {
  render(<Page />);
}

it("shows the user's take for a rated title, even with no TMDB reviews", () => {
  renderPage();
  expect(screen.getByRole("heading", { name: "Reviews" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Your take" })).toBeInTheDocument();
  expect(screen.getByText("A classic.")).toBeInTheDocument();
});

it("a save from the card's Edit updates the card and the Rate button", async () => {
  renderPage();
  fireEvent.click(screen.getByRole("button", { name: /Edit your rating$/ }));
  fireEvent.click(screen.getByRole("button", { name: "Save 7" }));
  expect(await screen.findByText("Changed my mind.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Rate this movie" })).toHaveTextContent("7/10");
  expect(mockSet).toHaveBeenCalledWith(550, "movie", "Fight Club", 7, "Changed my mind.");
});

it("removing the rating removes the card and the empty section", async () => {
  renderPage();
  fireEvent.click(screen.getByRole("button", { name: "Rate this movie" }));
  fireEvent.click(screen.getByRole("button", { name: "Remove" }));
  await waitFor(() => expect(screen.queryByRole("heading", { name: "Your take" })).toBeNull());
  expect(screen.queryByRole("heading", { name: "Reviews" })).toBeNull();
});
