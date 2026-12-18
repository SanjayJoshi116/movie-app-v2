import { fireEvent, render, screen } from "@testing-library/react";
import { TestRouter } from "../../testUtils/TestRouter";
import { useAppContext } from "../../context/useAppContext";
import { useWatchedContext } from "../../context/WatchedContext";
import { useWatchlistContext } from "../../context/WatchlistContext";
import { useListsContext } from "../../context/useListsContext";
import { useTmdbConnected } from "../../hooks/useTmdbConnected";
import { fetchStats } from "../../api/userApi";
import WatchedPage from "../WatchedPage";
import WatchlistPage from "../WatchlistPage";
import ListsPage from "../ListsPage";
import StatsPage from "../StatsPage";

// teaching-empty-states: load-states spec, "Empty library pages offer ways to start".

jest.mock("../../api/userApi", () => ({ __esModule: true, fetchStats: jest.fn() }));
jest.mock("../../context/useAppContext", () => ({ useAppContext: jest.fn() }));
jest.mock("../../context/WatchedContext", () => ({ useWatchedContext: jest.fn() }));
jest.mock("../../context/WatchlistContext", () => ({ useWatchlistContext: jest.fn() }));
// WatchlistPage rates through useRateTitle (shared-detail-header); none of these tests rate.
jest.mock("../../hooks/useRateTitle", () => ({ useRateTitle: () => ({ save: async () => undefined, remove: async () => undefined }) }));
jest.mock("../../context/useListsContext", () => ({ useListsContext: jest.fn() }));
jest.mock("../../hooks/useTmdbConnected", () => ({ useTmdbConnected: jest.fn() }));
jest.mock("../../components/RateQueuePrompt", () => ({ RateQueuePrompt: () => null }));
jest.mock("../../hooks/useActionIconColor", () => ({ useActionIconColor: () => "inherit" }));
// The dialogs themselves have their own tests: here only that the page opens them.
jest.mock("../../components/CSVUploadModal", () => ({ __esModule: true, default: () => <div>Watched CSV import dialog</div> }));
jest.mock("../../components/TmdbImportModal", () => ({ __esModule: true, default: () => <div>TMDB import dialog</div> }));
jest.mock("../../components/lists/CSVImportAllModal", () => ({ __esModule: true, default: () => <div>Import All dialog</div> }));
jest.mock("../../components/lists/CSVListImportModal", () => ({
  __esModule: true,
  default: ({ open }: { open: boolean }) => (open ? <div>List CSV import dialog</div> : null),
}));
jest.mock("../../hooks/useToast", () => {
  const toast = { showSuccess: jest.fn(), showError: jest.fn(), showInfo: jest.fn(), showWarning: jest.fn() };
  return { useToast: () => toast };
});

jest.setTimeout(20_000);

const mockConnected = useTmdbConnected as jest.Mock;

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
  window.scrollTo = jest.fn();
});

beforeEach(() => {
  (useAppContext as jest.Mock).mockReturnValue({
    watchedList: [], watchlist: [], allRatings: {},
    removeFromWatched: jest.fn(), clearAllWatched: jest.fn(), removeFromWatchlist: jest.fn(), clearAllWatchlist: jest.fn(),
    getRating: () => null, setRating: jest.fn(), removeRating: jest.fn(), isWatched: () => false,
  });
  const loaded = { isLoading: false, hasLoaded: true, error: null, reload: jest.fn(), removeMany: jest.fn(), add: jest.fn(), remove: jest.fn() };
  (useWatchedContext as jest.Mock).mockReturnValue(loaded);
  (useWatchlistContext as jest.Mock).mockReturnValue(loaded);
  (useListsContext as jest.Mock).mockReturnValue({
    lists: [], isLoading: false, error: null, reloadLists: jest.fn(), createList: jest.fn(), deleteList: jest.fn(),
  });
});

afterEach(() => { jest.clearAllMocks(); sessionStorage.clear(); });

const renderAt = (path: string, page: React.ReactElement) =>
  render(<TestRouter initialEntries={[path]}>{page}</TestRouter>);

describe("Watched", () => {
  it("offers browsing and a CSV import, and no TMDB import while not connected", () => {
    mockConnected.mockReturnValue(false);
    renderAt("/watched", <WatchedPage />);
    expect(screen.getByRole("link", { name: "Browse movies" })).toHaveAttribute("href", "/movies");
    expect(screen.queryByRole("button", { name: /Import from TMDB/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Import from CSV/ }));
    expect(screen.getByText("Watched CSV import dialog")).toBeInTheDocument();
  });

  it("asks for the TMDB status only once loaded and empty, and offers the import when connected", () => {
    mockConnected.mockReturnValue(true);
    renderAt("/watched", <WatchedPage />);
    expect(mockConnected).toHaveBeenCalledWith(true);
    fireEvent.click(screen.getByRole("button", { name: /Import from TMDB/ }));
    expect(screen.getByText("TMDB import dialog")).toBeInTheDocument();
  });

  it("shows no start actions while the history is loading", () => {
    mockConnected.mockReturnValue(true);
    (useWatchedContext as jest.Mock).mockReturnValue({ isLoading: true, hasLoaded: false, error: null, reload: jest.fn(), removeMany: jest.fn() });
    renderAt("/watched", <WatchedPage />);
    expect(screen.queryByRole("button", { name: /Import from CSV/ })).not.toBeInTheDocument();
    expect(mockConnected).not.toHaveBeenCalledWith(true);
  });
});

describe("Watchlist", () => {
  it("offers browsing, a TMDB import when connected, and restoring a backup", () => {
    mockConnected.mockReturnValue(true);
    renderAt("/watchlist", <WatchlistPage />);
    expect(screen.getByRole("link", { name: "Browse popular" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Import from TMDB/ }));
    expect(screen.getByText("TMDB import dialog")).toBeInTheDocument();
  });

  it("opens Import All from Restore a backup", () => {
    mockConnected.mockReturnValue(false);
    renderAt("/watchlist", <WatchlistPage />);
    expect(screen.queryByRole("button", { name: /Import from TMDB/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Restore a backup/ }));
    expect(screen.getByText("Import All dialog")).toBeInTheDocument();
  });
});

describe("Lists", () => {
  it("offers creating a list and importing one, with the collection hint", () => {
    renderAt("/lists", <ListsPage />);
    expect(screen.getByRole("button", { name: /Create a list/ })).toBeInTheDocument();
    expect(screen.getByText(/save the whole collection as a list/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Import a list from CSV/ }));
    expect(screen.getByText("List CSV import dialog")).toBeInTheDocument();
  });
});

describe("Stats", () => {
  it("offers rating, a watched-history import and browsing on an empty account", async () => {
    (fetchStats as jest.Mock).mockResolvedValue({ data: { totalWatched: 0 } });
    renderAt("/stats", <StatsPage />);
    expect(await screen.findByRole("link", { name: /Rate a few titles/ })).toHaveAttribute("href", "/welcome");
    expect(screen.getByRole("link", { name: "Browse movies" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Import watched history/ }));
    await screen.findByText("Watched CSV import dialog");
  });

  it("shows the error, not the start actions, when stats fail to load", async () => {
    (fetchStats as jest.Mock).mockRejectedValue(new Error("offline"));
    renderAt("/stats", <StatsPage />);
    expect(await screen.findByText("Couldn't load your stats")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Rate a few titles/ })).not.toBeInTheDocument();
  });
});
