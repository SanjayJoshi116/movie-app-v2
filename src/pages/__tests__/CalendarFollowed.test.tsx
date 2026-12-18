import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TestRouter } from "../../testUtils/TestRouter";
import CalendarPage from "../CalendarPage";
import { discoverMovies, discoverTV } from "../../api/tmdb";
import { fetchFollowedUpcoming } from "../../api/userApi";
import { buildIcs } from "../../utils/ics";
import { localISODate } from "../../utils/formatDate";

// calendar-followed-people: the "From people you follow" switch adds saved
// releases from followed people to the popular ones.

jest.mock("../../api/tmdb", () => ({ discoverMovies: jest.fn(), discoverTV: jest.fn() }));
jest.mock("../../api/userApi", () => ({ fetchFollowedUpcoming: jest.fn() }));
jest.mock("../../utils/export", () => ({ downloadBlob: jest.fn() }));
jest.mock("../../utils/ics", () => ({ buildIcs: jest.fn(() => "") }));

const mockMovies = discoverMovies as jest.Mock;
const mockTV = discoverTV as jest.Mock;
const mockFollowed = fetchFollowedUpcoming as jest.Mock;
const mockIcs = buildIcs as jest.Mock;

const day = localISODate(new Date(Date.now() + 2 * 24 * 60 * 60 * 1000));
const page = (results: unknown[]) => ({ data: { results, total_pages: 1 } });
const popularMovie = { id: 1, title: "Big Film", poster_path: null, release_date: day, vote_average: 7 };
const popularShow = { id: 2, name: "Big Show", poster_path: null, first_air_date: day, vote_average: 7 };
const followedItem = (id: number, type: "movie" | "tv", title: string, people: string[]) => ({
  id, type, title, posterPath: null, voteAverage: 6, releaseDate: day, people,
});

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

beforeEach(() => {
  jest.clearAllMocks();
  sessionStorage.clear();
  mockMovies.mockResolvedValue(page([popularMovie]));
  mockTV.mockResolvedValue(page([popularShow]));
  mockFollowed.mockResolvedValue({ data: {
    items: [
      followedItem(1, "movie", "Big Film", ["Greta Gerwig"]),
      followedItem(9, "movie", "Small Film", ["Greta Gerwig", "Brad Pitt", "Third One"]),
      followedItem(8, "tv", "Small Show", ["Brad Pitt"]),
    ],
    uncachedPeople: 0,
  } });
});

const renderPage = () => render(<TestRouter><CalendarPage /></TestRouter>);
const toggle = () => fireEvent.click(screen.getByRole("switch", { name: "From people you follow" }));

it("is off by default and makes no followed request", async () => {
  renderPage();
  await screen.findByText("Big Film");
  expect(mockFollowed).not.toHaveBeenCalled();
  expect(screen.queryByText("Small Film")).toBeNull();
});

it("adds followed titles once each, marked with who they come from", async () => {
  renderPage();
  await screen.findByText("Big Film");
  toggle();
  expect(await screen.findByText("Small Film")).toBeInTheDocument();
  expect(screen.getAllByText("Big Film")).toHaveLength(1);
  expect(screen.getByText("Followed: Greta Gerwig")).toBeInTheDocument();
  expect(screen.getByText("Followed: Greta Gerwig, Brad Pitt +1")).toBeInTheDocument();
  expect(sessionStorage.getItem("calendar_followed")).toBe("1");
});

it("the media filter applies to followed titles", async () => {
  renderPage();
  await screen.findByText("Big Film");
  toggle();
  await screen.findByText("Small Show");
  fireEvent.click(screen.getByText("TV Shows"));
  // The switch refetches behind a skeleton, so "Small Film" is gone at once:
  // wait for the TV list itself, not only for the absence.
  expect(await screen.findByText("Big Show")).toBeInTheDocument();
  expect(screen.getByText("Small Show")).toBeInTheDocument();
  expect(screen.queryByText("Small Film")).toBeNull();
});

it("the title filter and the export include the added titles", async () => {
  renderPage();
  await screen.findByText("Big Film");
  toggle();
  await screen.findByText("Small Film");
  fireEvent.change(screen.getByPlaceholderText("Search title…"), { target: { value: "small" } });
  await waitFor(() => expect(screen.queryByText("Big Film")).toBeNull());
  fireEvent.click(screen.getByRole("button", { name: /Export iCal/ }));
  const exported = mockIcs.mock.calls.at(-1)[0] as { items: { title: string }[] }[];
  expect(exported.flatMap((g) => g.items.map((i) => i.title)).sort()).toEqual(["Small Film", "Small Show"]);
});

it("says when some followed people aren't loaded yet", async () => {
  mockFollowed.mockResolvedValue({ data: { items: [], uncachedPeople: 3 } });
  renderPage();
  await screen.findByText("Big Film");
  toggle();
  expect(await screen.findByText(/Some followed people's releases aren't loaded yet/)).toBeInTheDocument();
});

it("a failed followed request keeps the popular releases and offers Retry", async () => {
  mockFollowed.mockRejectedValueOnce(new Error("down"));
  renderPage();
  await screen.findByText("Big Film");
  toggle();
  expect(await screen.findByText("Couldn't load releases from people you follow")).toBeInTheDocument();
  expect(screen.getByText("Big Film")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await act(() => Promise.resolve());
  expect(await screen.findByText("Small Film")).toBeInTheDocument();
  expect(mockFollowed).toHaveBeenCalledTimes(2);
});

it("turning it off removes the added titles", async () => {
  renderPage();
  await screen.findByText("Big Film");
  toggle();
  await screen.findByText("Small Film");
  toggle();
  await waitFor(() => expect(screen.queryByText("Small Film")).toBeNull());
});
