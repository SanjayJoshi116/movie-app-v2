import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { bulkImport, emptyBulkResult, sessionGuard, SessionEndedError } from "../../api/userApi";
import { fetchMovieDetails, fetchTVDetails } from "../../api/tmdb";
import { BulkMarkWatchedDialog } from "../BulkMarkWatchedDialog";
import { LibrarySelectTools } from "../LibrarySelectTools";
import { useSelectMode } from "../../hooks/useSelection";
import { bulkWatchEntries } from "../../utils/bulkMarkWatched";
import { resetPacer } from "../../utils/pacedLookup";
import type { BulkWatchTitle } from "../../utils/bulkMarkWatched";

// library-bulk-actions: the bulk mark-watched dialog and the select bar's Remove.

jest.setTimeout(30_000);
const SLOW = { timeout: 10_000 };

const mockToast = { showSuccess: jest.fn(), showError: jest.fn(), showInfo: jest.fn() };
jest.mock("../../hooks/useToast", () => ({ useToast: () => mockToast }));
const mockWatched = { reload: jest.fn() };
jest.mock("../../context/WatchedContext", () => ({ useWatchedContext: () => mockWatched }));
jest.mock("../../api/tmdb", () => ({ __esModule: true, fetchMovieDetails: jest.fn(), fetchTVDetails: jest.fn() }));

let sessionCurrent = true;
jest.mock("../../api/userApi", () => {
  const actual = jest.requireActual("../../api/userApi");
  return { ...actual, bulkImport: jest.fn(), sessionGuard: jest.fn() };
});

const movie = fetchMovieDetails as jest.Mock;
const tv = fetchTVDetails as jest.Mock;
const mockBulk = bulkImport as jest.Mock;

const titles: BulkWatchTitle[] = [
  { id: 1, type: "movie", title: "Heat", posterPath: null, voteAverage: 8 },
  { id: 2, type: "tv", title: "Show", posterPath: null, voteAverage: 8 },
  { id: 3, type: "movie", title: "Gone", posterPath: null, voteAverage: 6 },
];

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

beforeEach(() => {
  jest.clearAllMocks();
  resetPacer();
  sessionCurrent = true;
  (sessionGuard as jest.Mock).mockImplementation(() => ({
    isCurrent: () => sessionCurrent,
    check: () => { if (!sessionCurrent) throw new SessionEndedError(); },
  }));
  movie.mockImplementation(async (id: number) => {
    if (id === 3) throw Object.assign(new Error("404"), { isAxiosError: true, response: { status: 404 } });
    return { data: { runtime: 170 } };
  });
  tv.mockResolvedValue({ data: { number_of_episodes: 20, episode_run_time: [45] } });
  mockBulk.mockResolvedValue({ ...emptyBulkResult(), added: 2, skipped: 1 });
  mockWatched.reload.mockResolvedValue(undefined);
});

describe("bulkWatchEntries", () => {
  it("records now, the device zone, the runtime and no platform", () => {
    const now = new Date("2026-03-01T12:00:00Z");
    const [entry] = bulkWatchEntries(titles.slice(0, 1), [170], now);
    expect(entry).toMatchObject({
      mediaId: 1, mediaType: "movie", watchedAt: "2026-03-01T12:00:00.000Z", runtimeMinutes: 170, platform: null,
    });
  });
});

describe("BulkMarkWatchedDialog", () => {
  it("looks up runtimes, writes once and reports what happened", async () => {
    const onDone = jest.fn();
    render(<BulkMarkWatchedDialog open titles={titles} onClose={jest.fn()} onDone={onDone} />);
    fireEvent.click(screen.getByRole("button", { name: /mark 3 titles watched/i }));
    await waitFor(() => expect(onDone).toHaveBeenCalled(), SLOW);
    const entries = mockBulk.mock.calls[0][1];
    expect(mockBulk.mock.calls[0][0]).toBe("watched");
    // A series is episodes × episode runtime; a failed lookup records none.
    expect(entries.map((e: { runtimeMinutes: number | null }) => e.runtimeMinutes)).toEqual([170, 900, null]);
    expect(mockWatched.reload).toHaveBeenCalled();
    expect(mockToast.showSuccess)
      .toHaveBeenCalledWith("2 marked watched, 1 already watched, 1 without a runtime.");
  });

  it("ends without a write when the session ends during the lookups", async () => {
    movie.mockImplementation(async () => { sessionCurrent = false; return { data: { runtime: 100 } }; });
    const onDone = jest.fn();
    render(<BulkMarkWatchedDialog open titles={titles} onClose={jest.fn()} onDone={onDone} />);
    fireEvent.click(screen.getByRole("button", { name: /mark 3 titles watched/i }));
    await waitFor(() => expect(movie).toHaveBeenCalled(), SLOW);
    await new Promise((r) => setTimeout(r, 100));
    expect(mockBulk).not.toHaveBeenCalled();
    expect(mockToast.showSuccess).not.toHaveBeenCalled();
    expect(mockToast.showError).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });
});

describe("LibrarySelectTools Remove", () => {
  function setup(onRemove: jest.Mock) {
    const { result } = renderHook(() => useSelectMode(titles, "view"));
    act(() => { result.current.start(); result.current.selection.selectAll(); });
    render(<LibrarySelectTools select={result.current} pageCount={3} collection="watchlist" onRemove={onRemove} />);
  }

  it("confirms with the count and reports the result", async () => {
    const onRemove = jest.fn().mockResolvedValue({ removed: 3, failed: 0 });
    setup(onRemove);
    fireEvent.click(screen.getByRole("button", { name: /remove/i }));
    expect(await screen.findByText("Remove 3 titles from your watchlist?")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Remove" }).at(-1)!);
    await waitFor(() => expect(mockToast.showSuccess).toHaveBeenCalledWith("3 removed from your watchlist."), SLOW);
    expect(onRemove.mock.calls[0][0].map((t: { id: number }) => t.id)).toEqual([1, 2, 3]);
  });

  it("reports titles a failed request kept", async () => {
    const onRemove = jest.fn().mockResolvedValue({ removed: 1, failed: 2 });
    setup(onRemove);
    fireEvent.click(screen.getByRole("button", { name: /remove/i }));
    fireEvent.click((await screen.findAllByRole("button", { name: "Remove" })).at(-1)!);
    await waitFor(() => expect(mockToast.showError)
      .toHaveBeenCalledWith("1 removed; 2 couldn't be removed. Please try again."), SLOW);
  });
});
