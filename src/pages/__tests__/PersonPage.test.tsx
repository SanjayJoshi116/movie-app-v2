import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { Route, Routes } from "react-router";
import { TestRouter } from "../../testUtils/TestRouter";
import { fetchPerson, fetchPersonImages, fetchPersonMovieCredits, fetchPersonTVCredits } from "../../api/tmdb";
import { useWatchedContext } from "../../context/WatchedContext";
import PersonPage from "../PersonPage";

jest.setTimeout(20_000);

jest.mock("../../api/tmdb", () => ({
  __esModule: true,
  fetchPerson: jest.fn(),
  fetchPersonMovieCredits: jest.fn(),
  fetchPersonTVCredits: jest.fn(),
  fetchPersonImages: jest.fn(),
}));
jest.mock("../../context/WatchedContext", () => ({ useWatchedContext: jest.fn() }));
jest.mock("../../hooks/useFollowedPeople", () => ({
  useFollowedPeople: () => ({ followed: [], isFollowing: () => false, follow: jest.fn(), unfollow: jest.fn(), error: null, loading: false }),
}));
jest.mock("../../hooks/useToast", () => {
  const toast = { showSuccess: jest.fn(), showError: jest.fn() };
  return { useToast: () => toast };
});
jest.mock("../../components/MediaCardGrid", () => ({
  MediaCardGrid: ({ items }: { items: { name: string; subtitle?: string }[] }) => (
    <ul>{items.map((i) => <li key={i.name}>{`${i.name}: ${i.subtitle ?? ""}`}</li>)}</ul>
  ),
}));

const person = { id: 287, name: "Brad Pitt", biography: "", known_for_department: "Acting", profile_path: null };
const credits = (titles: string[]) => ({
  data: { cast: titles.map((title, i) => ({ id: i + 1, title, release_date: "2000-01-01", credit_id: `c${i}` })), crew: [] },
});

/** `seen` holds "movie-1" style keys. */
const mockWatched = (seen: string[], state = { hasLoaded: true, isLoading: false }) =>
  (useWatchedContext as jest.Mock).mockReturnValue({
    watchedList: seen.map((key) => ({ type: key.split("-")[0], id: Number(key.split("-")[1]) })), ...state,
  });

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
  window.scrollTo = jest.fn();
});

beforeEach(() => {
  jest.clearAllMocks();
  mockWatched([]);
  (fetchPerson as jest.Mock).mockResolvedValue({ data: person });
  (fetchPersonImages as jest.Mock).mockResolvedValue({ data: { profiles: [] } });
});

const renderPage = () =>
  render(
    <TestRouter initialEntries={["/person/287"]}>
      <Routes><Route path="/person/:id" element={<PersonPage />} /></Routes>
    </TestRouter>,
  );

it("shows an error with Retry, not 'No credits', when the credit requests fail", async () => {
  (fetchPersonMovieCredits as jest.Mock).mockRejectedValueOnce(new Error("down")).mockResolvedValue(credits(["Se7en"]));
  (fetchPersonTVCredits as jest.Mock).mockRejectedValueOnce(new Error("down")).mockResolvedValue(credits([]));
  renderPage();
  expect(await screen.findByText("Couldn't load credits")).toBeInTheDocument();
  expect(screen.queryByText("No credits available")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: /Retry/ }));
  expect(await screen.findByRole("tab", { name: "Movies (1)" })).toBeInTheDocument();
  expect(fetchPerson).toHaveBeenCalledTimes(1);
  expect(fetchPersonMovieCredits).toHaveBeenCalledTimes(2);
});

it("keeps the tabs that loaded and flags the partial failure", async () => {
  (fetchPersonMovieCredits as jest.Mock).mockResolvedValue(credits(["Se7en"]));
  (fetchPersonTVCredits as jest.Mock).mockRejectedValue(new Error("down"));
  renderPage();
  expect(await screen.findByText("Some credits couldn't be loaded.")).toBeInTheDocument();
  expect(screen.getByRole("tab", { name: "Movies (1)" })).toBeInTheDocument();
});

it("says no credits only when the requests succeeded with none", async () => {
  (fetchPersonMovieCredits as jest.Mock).mockResolvedValue(credits([]));
  (fetchPersonTVCredits as jest.Mock).mockResolvedValue(credits([]));
  renderPage();
  expect(await screen.findByText("No credits available")).toBeInTheDocument();
  expect(screen.queryByText("Couldn't load credits")).toBeNull();
});

// load-states: a malformed photos answer hides Photos only.
it.each([[{}], [{ profiles: null }], [[]]])("renders the person without Photos when the photos answer is %j", async (body) => {
  (fetchPersonMovieCredits as jest.Mock).mockResolvedValue(credits(["Se7en"]));
  (fetchPersonTVCredits as jest.Mock).mockResolvedValue(credits([]));
  (fetchPersonImages as jest.Mock).mockResolvedValue({ data: body });
  renderPage();
  expect(await screen.findByRole("tab", { name: "Movies (1)" })).toBeInTheDocument();
  expect(screen.queryByRole("tab", { name: /Photos/ })).toBeNull();
});

it("shows only the photo entries that have an image path", async () => {
  (fetchPersonMovieCredits as jest.Mock).mockResolvedValue(credits(["Se7en"]));
  (fetchPersonTVCredits as jest.Mock).mockResolvedValue(credits([]));
  (fetchPersonImages as jest.Mock).mockResolvedValue({ data: { profiles: [{ file_path: "/a.jpg" }, null, { file_path: 5 }] } });
  renderPage();
  expect(await screen.findByRole("tab", { name: "Photos (1)" })).toBeInTheDocument();
});

describe("seen marks (person-seen-marks)", () => {
  const film = (id: number, extra: object) => ({ id, title: `Film ${id}`, poster_path: null, release_date: "2000-01-01", ...extra });

  beforeEach(() => {
    (fetchPersonMovieCredits as jest.Mock).mockResolvedValue({ data: {
      cast: [film(1, { character: "A" }), film(1, { character: "B" }), film(2, { character: "C" }), film(3, { character: "D", release_date: "" })],
      crew: [
        film(4, { job: "Director" }), film(5, { job: "Director" }), film(6, { job: "Director", release_date: "9999-01-01" }),
        film(7, { job: "Producer" }),
      ],
    } });
    (fetchPersonTVCredits as jest.Mock).mockResolvedValue({ data: {
      cast: [{ id: 1, name: "Show 1", poster_path: null, first_air_date: "2001-01-01", character: "E" }], crew: [],
    } });
  });

  const openTab = async (name: RegExp) => fireEvent.click(await screen.findByRole("tab", { name }));

  it("marks and counts films acted in, each once", async () => {
    mockWatched(["movie-1"]);
    renderPage();
    expect(await screen.findByText("1 of 2 seen")).toBeInTheDocument();
    expect(screen.getByText("Film 1: A / B, Seen")).toBeInTheDocument();
    expect(screen.getByText("Film 2: C")).toBeInTheDocument();
  });

  it("marks TV credits without a count", async () => {
    mockWatched(["tv-1"]);
    renderPage();
    expect(await screen.findByText("0 of 2 seen")).toBeInTheDocument();
    await openTab(/^TV Shows/);
    expect(await screen.findByText("Show 1: E, Seen")).toBeInTheDocument();
    expect(screen.getAllByText(/ seen$/)).toHaveLength(1); // the Movies tab's line
  });

  it("counts only released directed films in Crew, and marks every job", async () => {
    mockWatched(["movie-4", "movie-7"]);
    renderPage();
    await openTab(/^Crew/);
    expect(await screen.findByText("Directed: 1 of 2 films seen")).toBeInTheDocument();
    expect(screen.getByText("Film 4: Director, Seen")).toBeInTheDocument();
    expect(screen.getByText("Film 7: Producer, Seen")).toBeInTheDocument();
  });

  it.each([
    ["loading", { hasLoaded: false, isLoading: true }],
    ["failed", { hasLoaded: false, isLoading: false }],
  ])("shows no marks or counts while the watched history is %s", async (_name, state) => {
    mockWatched(["movie-1", "movie-4"], state);
    renderPage();
    expect(await screen.findByText("Film 1: A / B")).toBeInTheDocument();
    await openTab(/^Crew/);
    expect(await screen.findByText("Film 4: Director")).toBeInTheDocument();
    expect(screen.queryByText(/ seen$/)).toBeNull();
  });
});
