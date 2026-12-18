import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Route, Routes } from "react-router";
import { TestRouter } from "../../testUtils/TestRouter";
import { fetchCollection } from "../../api/tmdb";
import { bulkImport } from "../../api/userApi";
import { useAppContext } from "../../context/useAppContext";
import { useWatchedContext } from "../../context/WatchedContext";
import { useToast } from "../../hooks/useToast";
import CollectionPage from "../CollectionPage";

// collection-pages: the collection-pages spec.

jest.mock("../../api/tmdb", () => ({ fetchCollection: jest.fn() }));
jest.mock("../../api/userApi", () => {
  const actual = jest.requireActual("../../api/userApi");
  return { ...actual, bulkImport: jest.fn() };
});
jest.mock("../../context/useAppContext", () => ({ useAppContext: jest.fn() }));
jest.mock("../../context/WatchedContext", () => ({ useWatchedContext: jest.fn() }));
jest.mock("../../components/lists/SaveAsListDialog", () => ({
  SaveAsListDialog: ({ defaultName, titles }: { defaultName: string; titles: { id: number }[] }) => (
    <div>Save dialog: {defaultName} ({titles.map((t) => t.id).join(",")})</div>
  ),
}));
jest.mock("../../hooks/useToast", () => {
  const toast = { showSuccess: jest.fn(), showError: jest.fn(), showInfo: jest.fn(), showUndo: jest.fn() };
  return { useToast: () => toast };
});

jest.setTimeout(20_000);

const mockFetch = fetchCollection as jest.Mock;
const mockBulk = bulkImport as jest.Mock;
const reloadWatchlist = jest.fn();

const nextYear = new Date().getFullYear() + 1;
const PARTS = [
  { id: 4, title: "Part Four", release_date: `${nextYear}-06-01`, poster_path: null, vote_average: 0 },
  { id: 2, title: "Part Two", release_date: "2004-01-01", poster_path: null, vote_average: 7 },
  { id: 1, title: "Part One", release_date: "2001-01-01", poster_path: "/one.jpg", vote_average: 8 },
  { id: 3, title: "Part Three", release_date: "2007-01-01", poster_path: null, vote_average: 6.5 },
];

function setup({ watched = [] as number[], listed = [] as number[], path = "/collection/50", watchedLoaded = true } = {}) {
  (useAppContext as jest.Mock).mockReturnValue({
    isInWatchlist: (id: number) => listed.includes(id),
    reloadWatchlist,
  });
  (useWatchedContext as jest.Mock).mockReturnValue({ isWatched: (id: number) => watched.includes(id), hasLoaded: watchedLoaded, isLoading: false });
  render(
    <TestRouter initialEntries={[path]}>
      <Routes><Route path="/collection/:id" element={<CollectionPage />} /></Routes>
    </TestRouter>,
  );
}

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

// Resolved values set here: CRA's Jest config resets mocks before every test.
beforeEach(() => {
  reloadWatchlist.mockResolvedValue(undefined);
  mockFetch.mockResolvedValue({ data: { id: 50, name: "Trilogy Collection", overview: "Three films.", backdrop_path: null, parts: PARTS } });
});
afterEach(() => jest.clearAllMocks());

it("lists the parts in release order, counts released ones seen and marks the upcoming", async () => {
  setup({ watched: [1, 2] });
  expect(await screen.findByRole("heading", { name: "Trilogy Collection" })).toBeInTheDocument();
  expect(screen.getByText("2 of 3 seen")).toBeInTheDocument();
  const names = screen.getAllByRole("link").map((a) => a.textContent ?? "");
  expect(names.findIndex((n) => n.includes("Part One"))).toBeLessThan(names.findIndex((n) => n.includes("Part Two")));
  expect(names.findIndex((n) => n.includes("Part Three"))).toBeLessThan(names.findIndex((n) => n.includes("Part Four")));
  expect(screen.getByText("2001, Seen")).toBeInTheDocument();
  expect(screen.getByText(`${nextYear}, Upcoming`)).toBeInTheDocument();
});

it("adds the unseen released parts to the watchlist in one write, and reports it", async () => {
  mockBulk.mockResolvedValue({ added: 1, skipped: 0, ignored: 0, overLimit: 0 });
  setup({ watched: [1], listed: [2] });
  fireEvent.click(await screen.findByRole("button", { name: /Add unseen to watchlist \(1\)/ }));
  await waitFor(() => expect(mockBulk).toHaveBeenCalledTimes(1));
  expect(mockBulk.mock.calls[0][0]).toBe("watchlist");
  expect(mockBulk.mock.calls[0][1]).toEqual([
    { mediaId: 3, mediaType: "movie", title: "Part Three", posterPath: null, voteAverage: 6.5 },
  ]);
  await waitFor(() => expect(useToast().showSuccess).toHaveBeenCalledWith("Added 1 to your watchlist"));
  expect(reloadWatchlist).toHaveBeenCalled();
});

it("reports a failed request as an error, never as added", async () => {
  // bulkImport counts a failed chunk instead of throwing.
  mockBulk.mockResolvedValue({ added: 0, skipped: 0, ignored: 0, overLimit: 0, failed: 1 });
  setup({ watched: [1], listed: [2] });
  fireEvent.click(await screen.findByRole("button", { name: /Add unseen to watchlist \(1\)/ }));
  await waitFor(() => expect(useToast().showError).toHaveBeenCalledWith(
    "Added 0 to your watchlist, 1 failed",
  ));
  expect(useToast().showSuccess).not.toHaveBeenCalled();
});

it("disables the action when every released part is watched or listed", async () => {
  setup({ watched: [1, 2], listed: [3] });
  expect(await screen.findByRole("button", { name: /Add unseen to watchlist$/ })).toBeDisabled();
});

it("waits for the watched history before counting or offering Add unseen", async () => {
  setup({ watched: [1, 2], watchedLoaded: false });
  expect(await screen.findByRole("heading", { name: "Trilogy Collection" })).toBeInTheDocument();
  expect(screen.queryByText(/of 3 seen/)).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Add unseen to watchlist/ })).toBeDisabled();
});

it("saves the collection as a list from the page", async () => {
  setup();
  fireEvent.click(await screen.findByRole("button", { name: /Save collection as list$/ }));
  expect(screen.getByText("Save dialog: Trilogy Collection (1,2,3,4)")).toBeInTheDocument();
});

it("shows not found for a TMDB 404 and for an invalid id", async () => {
  mockFetch.mockRejectedValue({ isAxiosError: true, response: { status: 404 } });
  setup();
  expect(await screen.findByText("Collection Not Found")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Retry/ })).not.toBeInTheDocument();
});

it("shows not found for an id that isn't a TMDB id, without a request", () => {
  setup({ path: "/collection/abc" });
  expect(mockFetch).not.toHaveBeenCalled();
  expect(screen.getAllByText(/not found/i).length).toBeGreaterThan(0);
});

it("shows an error with Retry for any other failure, and retries", async () => {
  mockFetch.mockRejectedValueOnce(new Error("offline"));
  setup();
  fireEvent.click(await screen.findByRole("button", { name: /Retry/ }));
  expect(await screen.findByRole("heading", { name: "Trilogy Collection" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Save collection as list$/ })).toBeInTheDocument();
});
