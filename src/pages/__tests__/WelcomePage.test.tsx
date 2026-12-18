import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Route, Routes } from "react-router";
import { TestRouter } from "../../testUtils/TestRouter";
import { fetchTrending } from "../../api/tmdb";
import WelcomePage, { interleaveTitles } from "../WelcomePage";
import type { MediaSummary } from "../../utils/mediaSummary";

// taste-seed: after sign-up, rate a few popular titles you've seen.

// The rating flow takes ~4.5 s in jsdom alone, so the 5 s default failed it
// under a loaded CI runner.
jest.setTimeout(20_000);

jest.mock("../../api/tmdb", () => ({ __esModule: true, fetchTrending: jest.fn() }));
type Rating = { id: number; type: string; userRating: number; review: string };
const mockRatings = {
  ratings: {} as Record<string, Rating>,
  get: jest.fn((id: number, type: string): Rating | null => mockRatings.ratings[`${type}-${id}`] ?? null),
  set: jest.fn(),
  remove: jest.fn(),
};
jest.mock("../../context/RatingsContext", () => ({ useRatingsContext: () => mockRatings }));
jest.mock("../../hooks/useToast", () => {
  const toast = { showSuccess: jest.fn(), showError: jest.fn() };
  return { useToast: () => toast };
});
// The real dialog has its own tests; this stand-in saves mockSaveScore and
// closes only on success.
let mockSaveScore = 8;
jest.mock("../../components/watchlist/RatingModal", () => ({
  RatingModal: ({ title, onSave, onClose }: { title: string; onSave: (r: number, v: string) => Promise<void>; onClose: () => void }) => (
    <div role="dialog" aria-label={`Rate: ${title}`}>
      <button onClick={() => { onSave(mockSaveScore, "").then(onClose, () => {}); }}>Save</button>
    </div>
  ),
}));

const mockTrending = fetchTrending as jest.Mock;
const movie = (id: number, title: string) => ({ id, title, poster_path: null, vote_average: 7 });
const show = (id: number, name: string) => ({ id, name, poster_path: null, vote_average: 7 });

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

beforeEach(() => {
  jest.clearAllMocks();
  mockSaveScore = 8;
  mockRatings.ratings = {};
  mockRatings.set.mockImplementation(async (id: number, type: string, _t: string, userRating: number) => {
    mockRatings.ratings = { ...mockRatings.ratings, [`${type}-${id}`]: { id, type, userRating, review: "" } };
  });
});

function answer(movies: object[], shows: object[]) {
  mockTrending.mockImplementation((type: string) =>
    Promise.resolve({ data: { page: 1, results: type === "movie" ? movies : shows } }));
}

function renderPage() {
  return render(
    <TestRouter initialEntries={["/welcome"]}>
      <Routes>
        <Route path="/welcome" element={<WelcomePage />} />
        <Route path="/recommendations" element={<p>For You page</p>} />
        <Route path="/movies" element={<p>Movies page</p>} />
      </Routes>
    </TestRouter>,
  );
}

it("interleaves movies and shows and keeps each title once", () => {
  const m = (id: number): MediaSummary => ({ id, type: "movie", title: `M${id}`, posterPath: null, voteAverage: 7, year: null });
  const t = (id: number): MediaSummary => ({ id, type: "tv", title: `T${id}`, posterPath: null, voteAverage: 7, year: null });
  expect(interleaveTitles([m(1), m(2), m(1)], [t(1)]).map((x) => x.title)).toEqual(["M1", "T1", "M2"]);
});

it("rates a title, shows its score and switches the way onward", async () => {
  answer([movie(1, "Dune")], [show(2, "Severance")]);
  renderPage();
  expect(screen.getByRole("button", { name: "Skip for now" })).toBeInTheDocument();
  fireEvent.click(await screen.findByRole("button", { name: "Rate Dune" }));
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByRole("button", { name: "Change rating: Dune, rated 8" })).toBeInTheDocument();
  expect(mockRatings.set).toHaveBeenCalledWith(1, "movie", "Dune", 8, "");
  expect(screen.getByText("1 rated")).toBeInTheDocument();
  fireEvent.click(screen.getAllByRole("button", { name: "Show my recommendations" })[0]!);
  expect(screen.getByText("For You page")).toBeInTheDocument();
});

it("a low rating alone doesn't lead to For You", async () => {
  mockSaveScore = 3;
  answer([movie(1, "Dune")], []);
  renderPage();
  fireEvent.click(await screen.findByRole("button", { name: "Rate Dune" }));
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByRole("button", { name: "Change rating: Dune, rated 3" })).toBeInTheDocument();
  expect(screen.getByText("1 rated · only ratings above 4 shape For You")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Show my recommendations" })).not.toBeInTheDocument();
  expect(screen.getAllByRole("button", { name: "Skip for now" }).length).toBeGreaterThan(0);
});

it("keeps the dialog open and no score when saving fails", async () => {
  answer([movie(1, "Dune")], []);
  mockRatings.set.mockRejectedValue(new Error("down"));
  renderPage();
  fireEvent.click(await screen.findByRole("button", { name: "Rate Dune" }));
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(mockRatings.set).toHaveBeenCalled());
  expect(screen.getByRole("dialog", { name: "Rate: Dune" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Rate Dune" })).toBeInTheDocument();
  expect(screen.getByText("0 rated")).toBeInTheDocument();
});

it("shows an error with Retry when the titles fail to load, and skip still works", async () => {
  mockTrending.mockRejectedValueOnce(new Error("down")).mockRejectedValueOnce(new Error("down"));
  renderPage();
  expect(await screen.findByText("Couldn't load popular titles")).toBeInTheDocument();
  answer([movie(1, "Dune")], []);
  fireEvent.click(screen.getByRole("button", { name: /Retry/ }));
  expect(await screen.findByRole("button", { name: "Rate Dune" })).toBeInTheDocument();
  fireEvent.click(screen.getAllByRole("button", { name: "Skip for now" })[0]!);
  expect(screen.getByText("Movies page")).toBeInTheDocument();
});

it("says so when no titles came back", async () => {
  answer([], []);
  renderPage();
  expect(await screen.findByText(/No popular titles to show right now/)).toBeInTheDocument();
});
