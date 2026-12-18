import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Route, Routes, useLocation } from "react-router";
import { TestRouter } from "../../testUtils/TestRouter";
import { fetchWatchlistFacts } from "../../api/userApi";
import { useAppContext } from "../../context/useAppContext";
import { useWatchlistContext } from "../../context/WatchlistContext";
import { useWatchedContext } from "../../context/WatchedContext";
import { useMyServices } from "../../hooks/useMyServices";
import type { WatchlistEntry } from "../../types";
import type { WatchlistFactDTO } from "../../types/domain";
import WatchlistPage from "../WatchlistPage";

// tonight-filters: length, genre and "On my services" on the Watchlist, and Surprise me.

jest.mock("../../api/userApi", () => ({ ...jest.requireActual("../../api/userApi"), fetchWatchlistFacts: jest.fn() }));
jest.mock("../../context/useAppContext", () => ({ useAppContext: jest.fn() }));
jest.mock("../../context/WatchlistContext", () => ({ useWatchlistContext: jest.fn() }));
jest.mock("../../context/WatchedContext", () => ({ useWatchedContext: jest.fn() }));
jest.mock("../../hooks/useMyServices", () => ({ useMyServices: jest.fn() }));
jest.mock("../../hooks/useRateTitle", () => ({ useRateTitle: () => ({ save: async () => undefined, remove: async () => undefined }) }));
jest.mock("../../hooks/useActionIconColor", () => ({ useActionIconColor: () => "#000000" }));
jest.mock("../../components/MarkWatchedModal", () => ({ MarkWatchedModal: () => null }));
jest.mock("../../components/SkeletonCard", () => ({ __esModule: true, default: () => <div data-testid="skeleton" /> }));
jest.mock("../../hooks/useToast", () => {
  const toast = { showSuccess: jest.fn(), showError: jest.fn(), showInfo: jest.fn(), showWarning: jest.fn(), showUndo: jest.fn() };
  return { useToast: () => toast };
});

jest.setTimeout(20_000);

const mockFacts = fetchWatchlistFacts as jest.Mock;

const entry = (id: number, title: string, extra: Partial<WatchlistEntry> = {}): WatchlistEntry =>
  ({ id, type: "movie", title, posterPath: null, voteAverage: 7, addedAt: "2026-01-01T00:00:00Z", ...extra });
const ENTRIES = [
  entry(1, "Short Film"),
  entry(2, "Long Film"),
  entry(3, "Pinned Short", { pinnedAt: "2026-02-01T00:00:00Z" }),
  entry(4, "Some Show", { type: "tv" }),
  entry(5, "Mystery Length"),
  entry(6, "Seen Short"),
];
const fact = (id: number, minutes: number | null, extra: Partial<WatchlistFactDTO> = {}): WatchlistFactDTO =>
  ({ id, type: "movie", minutes, genres: [18], services: [], gone: false, ...extra });
const FACTS = [
  fact(1, 90, { services: [8] }), fact(2, 180, { genres: [35] }), fact(3, 95), fact(4, 40, { type: "tv", genres: [16] }), fact(5, null),
];
const answer = (items: WatchlistFactDTO[], unchecked = 0, next: number | null = null) => ({ data: { items, unchecked, next } });
const myServices = (ids: number[], extra = {}) => ({
  services: ids.map((providerId) => ({ providerId, name: `S${providerId}`, logoPath: null, addedAt: "" })),
  loading: false, error: null, retry: jest.fn(), ...extra,
});

function setup(watchlist: WatchlistEntry[]) {
  (useAppContext as jest.Mock).mockReturnValue({
    watchlist, removeFromWatchlist: jest.fn(), clearAllWatchlist: jest.fn(), getRating: () => undefined,
    isWatched: (id: number) => id === 6,
  });
}

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
  window.scrollTo = jest.fn();
});

beforeEach(() => {
  sessionStorage.clear();
  setup(ENTRIES);
  (useWatchlistContext as jest.Mock).mockReturnValue({
    isLoading: false, hasLoaded: true, error: null, reload: jest.fn(), removeMany: jest.fn(), setPinned: jest.fn(),
  });
  (useWatchedContext as jest.Mock).mockReturnValue({ isLoading: false, hasLoaded: true, error: null, add: jest.fn(), remove: jest.fn() });
  (useMyServices as jest.Mock).mockReturnValue(myServices([8]));
  mockFacts.mockResolvedValue(answer(FACTS));
});

const Opened = () => <div data-testid="opened">{useLocation().pathname}</div>;
const renderPage = (url = "/watchlist") => render(
  <TestRouter initialEntries={[url]}>
    <Routes>
      <Route path="/watchlist" element={<WatchlistPage />} />
      <Route path="*" element={<Opened />} />
    </Routes>
  </TestRouter>,
);
const shown = () => ENTRIES.map((e) => e.title).filter((t) => screen.queryByText(t) !== null);
async function pick(select: string, option: string) {
  fireEvent.mouseDown(screen.getByRole("combobox", { name: select }));
  fireEvent.click(await screen.findByTitle(option));
}
const servicesSwitch = () => screen.getByRole("switch", { name: "On my services" });

it("asks for nothing until a filter is used", async () => {
  renderPage();
  fireEvent.change(screen.getByPlaceholderText("Search title…"), { target: { value: "short" } });
  await waitFor(() => expect(shown()).toEqual(["Short Film", "Pinned Short", "Seen Short"]));
  expect(mockFacts).not.toHaveBeenCalled();
});

it("filters by length, pinned and by-episode titles included, and counts what it can't judge", async () => {
  renderPage();
  await pick("Length", "Up to 100 min");
  expect(await screen.findByText("1 title couldn't be checked.")).toBeInTheDocument();
  expect(shown()).toEqual(["Short Film", "Pinned Short", "Some Show"]);
  expect(screen.getByText("About 40 min an episode")).toBeInTheDocument();
  expect(mockFacts).toHaveBeenCalledWith("US", 0);

  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() => expect(mockFacts).toHaveBeenCalledTimes(2));

  fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
  await waitFor(() => expect(shown()).toHaveLength(6));
  expect(sessionStorage.getItem("watchlist_length")).toBe("any");
});

it("goes through every page of the watchlist, each until it checks nothing more", async () => {
  mockFacts.mockResolvedValueOnce(answer([fact(1, 90)], 0, 500))
    .mockResolvedValueOnce(answer([fact(2, 180)], 0, null));
  renderPage();
  await pick("Length", "Up to 100 min");
  await waitFor(() => expect(shown()).toEqual(["Short Film"]));
  expect(mockFacts.mock.calls).toEqual([["US", 0], ["US", 500]]);
  expect(await screen.findByText(/titles? couldn't be checked\./)).toBeInTheDocument();
});

it("leaves out a title TMDB doesn't know, without counting it as unchecked", async () => {
  mockFacts.mockResolvedValue(answer([...FACTS.filter((f) => f.id !== 5), fact(5, null, { genres: [], services: null, gone: true })]));
  renderPage();
  await pick("Length", "Up to 100 min");
  await waitFor(() => expect(shown()).toEqual(["Short Film", "Pinned Short", "Some Show"]));
  expect(screen.queryByText(/couldn't be checked/)).toBeNull();
});

it("looks up a title that joins the unwatched ones while a filter is on", async () => {
  const { rerender } = renderPage();
  await pick("Length", "Up to 100 min");
  await screen.findByText("1 title couldn't be checked.");
  expect(mockFacts).toHaveBeenCalledTimes(1);

  // Added in another tab: not asked about yet, so asked about now. Once.
  mockFacts.mockResolvedValue(answer([...FACTS, fact(7, 30)]));
  setup([...ENTRIES, entry(7, "New Short")]);
  rerender(
    <TestRouter initialEntries={["/watchlist"]}>
      <Routes>
        <Route path="/watchlist" element={<WatchlistPage />} />
      </Routes>
    </TestRouter>,
  );
  expect(await screen.findByText("New Short")).toBeInTheDocument();
  expect(mockFacts).toHaveBeenCalledTimes(2);
});

it("offers the genres found and filters by one", async () => {
  renderPage();
  fireEvent.mouseDown(screen.getByRole("combobox", { name: "Genre" }));
  expect(await screen.findByTitle("Animation")).toBeInTheDocument();
  expect(screen.queryByTitle("Horror")).toBeNull();
  fireEvent.click(screen.getByTitle("Comedy"));
  await waitFor(() => expect(shown()).toEqual(["Long Film"]));
});

it("on my services leaves out what only a store has", async () => {
  renderPage();
  fireEvent.click(servicesSwitch());
  await waitFor(() => expect(shown()).toEqual(["Short Film"]));
});

it("without saved services the switch is off, disabled and says where to add them", async () => {
  sessionStorage.setItem("watchlist_on_services", "1");
  (useMyServices as jest.Mock).mockReturnValue(myServices([]));
  renderPage();
  expect(servicesSwitch()).toBeDisabled();
  expect(servicesSwitch()).not.toBeChecked();
  expect(screen.getByText(/Add the services you have in Edit Profile/)).toBeInTheDocument();
  expect(shown()).toHaveLength(6);
  expect(mockFacts).not.toHaveBeenCalled();
});

it("a failed services load shows an error, not an unfiltered or empty list", async () => {
  sessionStorage.setItem("watchlist_on_services", "1");
  const failed = myServices([], { error: new Error("down") });
  (useMyServices as jest.Mock).mockReturnValue(failed);
  renderPage();
  fireEvent.click(await screen.findByRole("button", { name: /Retry/ }));
  expect(failed.retry).toHaveBeenCalled();
  expect(shown()).toEqual([]);
});

it("shows titles as their facts arrive and asks until nothing new comes", async () => {
  let finish!: (v: unknown) => void;
  mockFacts.mockResolvedValueOnce(answer([fact(1, 90)], 4))
    .mockReturnValueOnce(new Promise((res) => { finish = res; }))
    .mockResolvedValueOnce(answer(FACTS.slice(0, 4), 1));
  renderPage();
  await pick("Length", "Up to 100 min");
  expect(await screen.findByText("Still checking 4 titles…")).toBeInTheDocument();
  expect(shown()).toEqual(["Short Film"]);
  await act(async () => { finish(answer(FACTS.slice(0, 4), 1)); });
  expect(await screen.findByText("1 title couldn't be checked.")).toBeInTheDocument();
  expect(shown()).toEqual(["Short Film", "Pinned Short", "Some Show"]);
  // The third brought nothing new, so there is no fourth.
  expect(mockFacts).toHaveBeenCalledTimes(3);
});

it("facts that can't be loaded give an error with Retry, never an empty list", async () => {
  mockFacts.mockRejectedValueOnce(new Error("down"));
  renderPage();
  await pick("Length", "Up to 2 hours");
  expect(await screen.findByText("Couldn't check your watchlist")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Retry/ }));
  await waitFor(() => expect(shown()).toEqual(["Short Film", "Pinned Short", "Some Show"]));
});

it("restores valid choices and drops others", async () => {
  sessionStorage.setItem("watchlist_length", "100");
  sessionStorage.setItem("watchlist_genre", "Bogus");
  renderPage();
  await waitFor(() => expect(shown()).toEqual(["Short Film", "Pinned Short", "Some Show"]));
  expect(sessionStorage.getItem("watchlist_genre")).toBe("");
});

it("Surprise me opens a title that passes, from any page of the list", async () => {
  // Page size 12: the only short film is far down the list.
  setup([...Array.from({ length: 30 }, (_, i) => entry(100 + i, `Filler ${i}`, { addedAt: "2026-03-01T00:00:00Z" })), ENTRIES[0]!]);
  jest.spyOn(Math, "random").mockReturnValue(0.999);
  renderPage("/watchlist?pageSize=12");
  expect(screen.queryByText("Short Film")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Surprise me/ }));
  expect(screen.getByTestId("opened")).toHaveTextContent("/movie/1");
  jest.restoreAllMocks();
});

it("Surprise me is disabled with nothing to pick", async () => {
  mockFacts.mockResolvedValue(answer([fact(2, 180)]));
  renderPage();
  expect(screen.getByRole("button", { name: /Surprise me/ })).toBeEnabled();
  await pick("Length", "Up to 45 min");
  expect(await screen.findByText("No items match your filters.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Surprise me/ })).toBeDisabled();
});
