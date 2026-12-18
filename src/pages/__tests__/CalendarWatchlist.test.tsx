import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TestRouter } from "../../testUtils/TestRouter";
import CalendarPage from "../CalendarPage";
import { discoverMovies, discoverTV } from "../../api/tmdb";
import { fetchWatchlistUpcoming } from "../../api/userApi";
import type { WatchlistUpcomingItemDTO } from "../../types/domain";
import { buildIcs } from "../../utils/ics";
import { formatDateDMY, localISODate } from "../../utils/formatDate";

// watchlist-releases: the "From your watchlist" switch adds the watchlist's
// releases to the popular ones.

jest.mock("../../api/tmdb", () => ({ discoverMovies: jest.fn(), discoverTV: jest.fn() }));
jest.mock("../../api/userApi", () => ({ fetchFollowedUpcoming: jest.fn(), fetchWatchlistUpcoming: jest.fn() }));
jest.mock("../../utils/export", () => ({ downloadBlob: jest.fn() }));
jest.mock("../../utils/ics", () => ({ buildIcs: jest.fn(() => "") }));

jest.setTimeout(20_000);

const mockUpcoming = fetchWatchlistUpcoming as jest.Mock;
const mockIcs = buildIcs as jest.Mock;

const inDays = (n: number) => localISODate(new Date(Date.now() + n * 24 * 60 * 60 * 1000));
const page = (results: unknown[]) => ({ data: { results, total_pages: 1 } });
const release = (id: number, title: string, overrides: Partial<WatchlistUpcomingItemDTO> = {}): WatchlistUpcomingItemDTO => ({
  id, type: "movie", title, posterPath: null, voteAverage: 6, releaseDate: inDays(3), kind: "digital", usDate: false,
  season: null, episode: null, ...overrides,
});
const answer = (items: WatchlistUpcomingItemDTO[], unchecked = 0, next: number | null = null) => ({ data: { items, unchecked, next } });

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

beforeEach(() => {
  sessionStorage.clear();
  mockIcs.mockReturnValue("");
  (discoverMovies as jest.Mock).mockResolvedValue(page([
    { id: 1, title: "Big Film", poster_path: null, release_date: inDays(2), vote_average: 7 },
  ]));
  (discoverTV as jest.Mock).mockResolvedValue(page([]));
});

async function open() {
  render(<TestRouter><CalendarPage /></TestRouter>);
  await screen.findByText("Big Film");
}
const toggle = () => fireEvent.click(screen.getByRole("switch", { name: "From your watchlist" }));

it("is off by default and asks nothing", async () => {
  await open();
  expect(mockUpcoming).not.toHaveBeenCalled();
});

it("adds each title once, marked with its kind of release, and exports them", async () => {
  mockUpcoming.mockResolvedValue(answer([
    release(1, "Big Film", { kind: "cinema", releaseDate: inDays(2) }),
    release(2, "Home Film", { usDate: true }),
    release(3, "My Show", { type: "tv", kind: "episode", season: 2, episode: 5 }),
  ]));
  await open();
  toggle();
  expect(await screen.findByText("Watchlist: digital release (US date)")).toBeInTheDocument();
  expect(screen.getByText("Watchlist: S2 E5")).toBeInTheDocument();
  expect(screen.getAllByText("Big Film")).toHaveLength(1);
  expect(screen.getByText("Watchlist: in cinemas")).toBeInTheDocument();
  expect(mockUpcoming).toHaveBeenCalledWith(inDays(0), inDays(7), "US", 0);
  expect(sessionStorage.getItem("calendar_watchlist")).toBe("1");

  fireEvent.click(screen.getByRole("button", { name: /Export iCal/ }));
  const exported = mockIcs.mock.calls.at(-1)[0] as { items: { title: string }[] }[];
  expect(exported.flatMap((g) => g.items.map((i) => i.title)).sort()).toEqual(["Big Film", "Home Film", "My Show"]);

  toggle();
  await waitFor(() => expect(screen.queryByText("Home Film")).toBeNull());
  expect(screen.getByText("Big Film")).toBeInTheDocument();
});

it("a title already shown stays under its day, and the mark names the other one", async () => {
  mockUpcoming.mockResolvedValue(answer([release(1, "Big Film")]));
  await open();
  toggle();
  expect(await screen.findByText(`Watchlist: digital release ${formatDateDMY(inDays(3))}`)).toBeInTheDocument();
  expect(screen.getAllByRole("separator")).toHaveLength(1); // one day's heading
});

it("says when nothing from the watchlist is released", async () => {
  mockUpcoming.mockResolvedValue(answer([]));
  await open();
  toggle();
  expect(await screen.findByText("Nothing from your watchlist is released in these days.")).toBeInTheDocument();
});

it("says how many titles aren't checked and checks more, keeping what's shown", async () => {
  mockUpcoming.mockResolvedValueOnce(answer([release(2, "Home Film")], 40))
    .mockResolvedValueOnce(answer([release(2, "Home Film"), release(4, "Found Later")], 0));
  await open();
  toggle();
  expect(await screen.findByText("40 watchlist titles haven't been checked for releases yet.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Check more" }));
  expect(screen.getByText("Home Film")).toBeInTheDocument();
  expect(await screen.findByText("Found Later")).toBeInTheDocument();
  expect(screen.queryByText(/haven't been checked/)).toBeNull();
});

it("asks for every page of the watchlist and counts each page's unchecked titles", async () => {
  mockUpcoming.mockResolvedValueOnce(answer([release(2, "Later Film", { releaseDate: inDays(5) })], 2, 500))
    .mockResolvedValueOnce(answer([release(3, "Sooner Film", { releaseDate: inDays(1) })], 3, null));
  await open();
  toggle();
  expect(await screen.findByText("5 watchlist titles haven't been checked for releases yet.")).toBeInTheDocument();
  expect(mockUpcoming.mock.calls.map((call) => call[3])).toEqual([0, 500]);
  expect(screen.getByText("Later Film")).toBeInTheDocument();
  expect(screen.getByText("Sooner Film")).toBeInTheDocument();
});

it("a failure keeps the popular releases and offers Retry", async () => {
  mockUpcoming.mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce(answer([release(2, "Home Film")]));
  await open();
  toggle();
  expect(await screen.findByText("Couldn't load releases from your watchlist")).toBeInTheDocument();
  expect(screen.getByText("Big Film")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(await screen.findByText("Home Film")).toBeInTheDocument();
});
