import { act, renderHook } from "@testing-library/react";
import { useTitleActions, type TitleSummary } from "../useTitleActions";

// shared-detail-header: marking opens the dialog, unmarking is immediate.

const mockWatched = { isWatched: jest.fn(), add: jest.fn(), remove: jest.fn() };
jest.mock("../../context/WatchedContext", () => ({ useWatchedContext: () => mockWatched }));
const mockWatchlistAdd = jest.fn();
jest.mock("../../context/WatchlistContext", () => ({
  useWatchlistContext: () => ({ isIn: () => false, add: mockWatchlistAdd, remove: jest.fn() }),
}));
jest.mock("../../context/RatingsContext", () => ({
  useRatingsContext: () => ({ get: () => undefined, set: jest.fn(), remove: jest.fn() }),
}));
const mockToast = { showSuccess: jest.fn(), showError: jest.fn() };
jest.mock("../useToast", () => ({ useToast: () => mockToast }));

const MOVIE: TitleSummary = { id: 550, type: "movie", title: "Fight Club", posterPath: null, backdropPath: null, voteAverage: 8.4 };

beforeEach(() => {
  // resetMocks empties implementations before each test: set them here.
  mockWatched.remove.mockResolvedValue(undefined);
  mockWatched.add.mockResolvedValue(undefined);
  mockWatchlistAdd.mockResolvedValue(undefined);
});

it("opens Mark as watched instead of writing when not watched", async () => {
  mockWatched.isWatched.mockReturnValue(false);
  const { result } = renderHook(() => useTitleActions(MOVIE));
  await act(async () => { await result.current.onWatchedClick(); });
  expect(result.current.markWatchedOpen).toBe(true);
  expect(mockWatched.add).not.toHaveBeenCalled();
  expect(mockWatched.remove).not.toHaveBeenCalled();
});

it("unmarks at once without the dialog when watched", async () => {
  mockWatched.isWatched.mockReturnValue(true);
  const { result } = renderHook(() => useTitleActions(MOVIE));
  await act(async () => { await result.current.onWatchedClick(); });
  expect(result.current.markWatchedOpen).toBe(false);
  expect(mockWatched.remove).toHaveBeenCalledWith(550, "movie");
  expect(mockToast.showSuccess).toHaveBeenCalledWith("Removed from watched");
});
