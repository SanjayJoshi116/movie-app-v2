import type { ReactNode } from "react";
import { App } from "antd";
import { act, fireEvent, renderHook, screen, waitFor } from "@testing-library/react";
import { useUndoableRemoval } from "../useUndoableRemoval";
import { RewatchesContext } from "../../context/RewatchesContext";
import { LibraryFullError } from "../../utils/restoreEntry";

// undo-removals: the messages and the session check the four places share.

let mockSession = 1;
jest.mock("../../api/userApi", () => ({
  __esModule: true,
  default: {},
  currentSessionGeneration: () => mockSession,
  isCurrentSession: (gen: number) => gen === mockSession,
  SessionEndedError: class extends Error {},
}));

const mockWatched = { remove: jest.fn(), restore: jest.fn() };
const mockWatchlist = { remove: jest.fn(), restore: jest.fn() };
jest.mock("../../context/WatchedContext", () => ({ useWatchedContext: () => mockWatched }));
jest.mock("../../context/WatchlistContext", () => ({ useWatchlistContext: () => mockWatchlist }));
const mockToast = { showError: jest.fn(), showSuccess: jest.fn(), showUndo: jest.fn() };
jest.mock("../useToast", () => ({ useToast: () => mockToast }));

const WATCH = { id: 550, type: "movie", title: "Fight Club", watchedAt: "2025-03-14T10:00:00Z", platform: "Netflix" };
const LISTED = { id: 550, type: "movie", title: "Fight Club", addedAt: "2025-01-01T00:00:00Z", pinnedAt: "2025-01-02T00:00:00Z" };

beforeEach(() => {
  mockSession = 1;
  mockWatched.remove.mockResolvedValue(WATCH);
  mockWatched.restore.mockResolvedValue(undefined);
  mockWatchlist.remove.mockResolvedValue(LISTED);
  mockWatchlist.restore.mockResolvedValue(false);
});

const unwatch = async () => {
  const { result } = renderHook(() => useUndoableRemoval());
  await act(async () => { await result.current.unwatch(550, "movie", "Fight Club"); });
};
const unlist = async () => {
  const { result } = renderHook(() => useUndoableRemoval());
  await act(async () => { await result.current.unlist(550, "movie", "Fight Club"); });
};
const pressUndo = () => act(async () => { mockToast.showUndo.mock.calls[0][2](); });

it("offers Undo for an unwatch and puts the same entry back", async () => {
  await unwatch();
  expect(mockToast.showUndo).toHaveBeenCalledWith("Removed from watched: Fight Club", "movie-550", expect.any(Function));
  expect(mockToast.showSuccess).not.toHaveBeenCalled();
  await pressUndo();
  expect(mockWatched.restore).toHaveBeenCalledWith(WATCH);
  expect(mockToast.showSuccess).toHaveBeenCalledWith("Fight Club is back in your watched history");
});

it("offers Undo for a watchlist removal", async () => {
  await unlist();
  expect(mockToast.showUndo).toHaveBeenCalledWith("Removed from watchlist: Fight Club", "movie-550", expect.any(Function));
  await pressUndo();
  expect(mockWatchlist.restore).toHaveBeenCalledWith(LISTED);
  expect(mockToast.showSuccess).toHaveBeenCalledWith("Fight Club is back in your watchlist");
});

it("says when the pin wasn't restored", async () => {
  mockWatchlist.restore.mockResolvedValue(true);
  await unlist();
  await pressUndo();
  expect(mockToast.showSuccess).toHaveBeenCalledWith(
    "Fight Club is back in your watchlist, not pinned: at most 50 titles can be pinned",
  );
});

it("does nothing once the session has changed", async () => {
  await unwatch();
  mockSession = 2;
  await pressUndo();
  expect(mockWatched.restore).not.toHaveBeenCalled();
  expect(mockToast.showSuccess).not.toHaveBeenCalled();
});

it("reports a refused removal and offers no Undo", async () => {
  mockWatched.remove.mockRejectedValue(new Error("down"));
  await unwatch();
  expect(mockToast.showError).toHaveBeenCalledWith("Failed to update watched status.");
  expect(mockToast.showUndo).not.toHaveBeenCalled();
});

it("offers no Undo when nothing was removed", async () => {
  mockWatchlist.remove.mockResolvedValue(undefined);
  await unlist();
  expect(mockToast.showSuccess).toHaveBeenCalledWith("Removed from watchlist");
  expect(mockToast.showUndo).not.toHaveBeenCalled();
});

it("reports a failed Undo, and a full collection by name", async () => {
  mockWatched.restore.mockRejectedValueOnce(new Error("down"));
  await unwatch();
  await pressUndo();
  expect(mockToast.showError).toHaveBeenCalledWith("Failed to put Fight Club back.");
  mockWatched.restore.mockRejectedValueOnce(new LibraryFullError());
  await pressUndo();
  expect(mockToast.showError).toHaveBeenCalledWith("Couldn't undo: your watched history is full.");
});

// rewatches: the server removes them with the watch, and Undo couldn't bring them back.
describe("a title with rewatches", () => {
  const countFor = jest.fn();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <App><RewatchesContext.Provider value={{ countFor } as never}>{children}</RewatchesContext.Provider></App>
  );
  const start = () => renderHook(() => useUndoableRemoval(), { wrapper }).result;

  beforeAll(() => {
    window.matchMedia = window.matchMedia ?? ((() => ({
      matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia);
  });

  it("asks with the count, then removes without Undo", async () => {
    countFor.mockResolvedValue(2);
    const hook = start();
    let done: Promise<void>;
    act(() => { done = hook.current.unwatch(550, "movie", "Fight Club"); });
    expect(await screen.findByText(/Also removes 2 rewatches of Fight Club/)).toBeInTheDocument();
    expect(mockWatched.remove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Mark Unwatched" }));
    await act(async () => { await done; });
    expect(mockWatched.remove).toHaveBeenCalledWith(550, "movie");
    expect(mockToast.showSuccess).toHaveBeenCalledWith("Removed from watched: Fight Club");
    expect(mockToast.showUndo).not.toHaveBeenCalled();
  });

  it("removes nothing when declined, and asks once for a double click", async () => {
    countFor.mockResolvedValue(1);
    const hook = start();
    let done: Promise<unknown>;
    act(() => {
      done = Promise.all([hook.current.unwatch(550, "movie", "Fight Club"), hook.current.unwatch(550, "movie", "Fight Club")]);
    });
    await screen.findByText(/Also removes 1 rewatch of Fight Club/);
    expect(countFor).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await act(async () => { await done; });
    expect(mockWatched.remove).not.toHaveBeenCalled();
  });

  it("stays instant with Undo when there are none", async () => {
    countFor.mockResolvedValue(0);
    const hook = start();
    await act(async () => { await hook.current.unwatch(550, "movie", "Fight Club"); });
    expect(mockToast.showUndo).toHaveBeenCalledTimes(1);
  });

  it("removes nothing when the count can't be read", async () => {
    countFor.mockRejectedValue(new Error("down"));
    const hook = start();
    await act(async () => { await hook.current.unwatch(550, "movie", "Fight Club"); });
    await waitFor(() => expect(mockToast.showError).toHaveBeenCalledWith("Failed to update watched status."));
    expect(mockWatched.remove).not.toHaveBeenCalled();
  });
});
