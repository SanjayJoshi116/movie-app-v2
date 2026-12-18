import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { TestRouter } from "../../testUtils/TestRouter";
import { useAppContext } from "../../context/useAppContext";
import { useRatingsContext } from "../../context/RatingsContext";
import { useToast } from "../../hooks/useToast";
import type { RatingEntry, RatingsMap, WatchedEntry } from "../../types";
import RatingsPage from "../RatingsPage";

// ratings-page: the ratings spec's "A page lists every rating" and siblings.

jest.mock("../../context/useAppContext", () => ({ useAppContext: jest.fn() }));
jest.mock("../../context/RatingsContext", () => ({
  ...jest.requireActual("../../context/RatingsContext"),
  useRatingsContext: jest.fn(),
}));
jest.mock("../../hooks/useToast", () => {
  const toast = { showSuccess: jest.fn(), showError: jest.fn(), showInfo: jest.fn(), showWarning: jest.fn() };
  return { useToast: () => toast };
});

// antd's Modal and Popconfirm can pass 5 s on a first render on a busy machine.
jest.setTimeout(20_000);

const rating = (over: Partial<RatingEntry>): RatingEntry => ({
  id: 1, type: "movie", title: "Movie", userRating: 7, review: "", ratedAt: "2026-03-14T12:00:00Z", ...over,
});
const asMap = (rows: RatingEntry[]): RatingsMap => Object.fromEntries(rows.map((r) => [`${r.type}-${r.id}`, r]));

const setRating = jest.fn();
const removeRating = jest.fn();
const reload = jest.fn();

function setup(
  rows: RatingEntry[],
  { watched = [] as WatchedEntry[], hasLoaded = true, isLoading = false, error = null as unknown } = {},
) {
  const map = asMap(rows);
  (useAppContext as jest.Mock).mockReturnValue({
    watchedList: watched, watchlist: [],
    getRating: (id: number, type: string) => map[`${type}-${id}`] ?? null,
  });
  // Writes go through useRateTitle, which reads set/remove from the ratings context.
  (useRatingsContext as jest.Mock).mockReturnValue({
    ratings: map, isLoading, hasLoaded, error, reload, set: setRating, remove: removeRating,
  });
  render(<TestRouter initialEntries={["/watched/ratings"]}><RatingsPage /></TestRouter>);
}

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
  window.scrollTo = jest.fn();
});

// In beforeEach: CRA's Jest config resets mocks before every test.
beforeEach(() => { reload.mockResolvedValue(undefined); });

afterEach(() => { jest.clearAllMocks(); sessionStorage.clear(); });

it("lists a title rated but never watched, linking to its page", () => {
  setup([rating({ id: 438631, title: "Dune", userRating: 9 })]);
  const link = screen.getByRole("link", { name: "Dune" });
  expect(link).toHaveAttribute("href", "/movie/438631");
  expect(screen.getByLabelText("Your score 9 of 10")).toBeInTheDocument();
});

it("shows an unknown TMDB score as a dash, and a known one from the library", () => {
  setup([rating({ id: 1, title: "Known" }), rating({ id: 2, title: "Unknown" })], {
    watched: [{ id: 1, type: "movie", title: "Known", posterPath: null, voteAverage: 7.8, watchedAt: "2026-01-01T00:00:00Z" }],
  });
  const rows = screen.getAllByRole("listitem");
  const known = rows.find((r) => within(r).queryByText("Known"))!;
  const unknown = rows.find((r) => within(r).queryByText("Unknown"))!;
  expect(within(known).getByText("TMDB 7.8")).toBeInTheDocument();
  expect(within(unknown).getByText("TMDB —")).toBeInTheDocument();
});

it("finds a rating by its review text, and says when nothing matches", () => {
  setup([rating({ id: 949, title: "Heat", review: "The diner scene is the film." }), rating({ id: 2, title: "Other" })]);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "diner scene" } });
  expect(screen.getByRole("link", { name: "Heat" })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Other" })).not.toBeInTheDocument();

  fireEvent.change(screen.getByRole("textbox"), { target: { value: "zzz" } });
  expect(screen.getByText('No ratings match "zzz".')).toBeInTheDocument();
});

it("saves an edited score and reports it", async () => {
  setRating.mockResolvedValue(undefined);
  setup([rating({ id: 5, title: "Edit me", userRating: 7 })]);
  fireEvent.click(screen.getByRole("button", { name: "Edit rating: Edit me" }));
  const dialog = await screen.findByRole("dialog");
  fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
  await waitFor(() => expect(setRating).toHaveBeenCalledWith(5, "movie", "Edit me", 7, ""));
  expect(useToast().showSuccess).toHaveBeenCalledWith("Rated Edit me 7/10");
});

it("keeps the dialog open and shows the error when a save fails", async () => {
  setRating.mockRejectedValue(new Error("offline"));
  setup([rating({ id: 5, title: "Edit me" })]);
  fireEvent.click(screen.getByRole("button", { name: "Edit rating: Edit me" }));
  const dialog = await screen.findByRole("dialog");
  fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
  await waitFor(() => expect(useToast().showError).toHaveBeenCalled());
  expect(screen.getByRole("dialog")).toBeInTheDocument();
});

it("deletes a rating after confirming", async () => {
  removeRating.mockResolvedValueOnce(undefined);
  setup([rating({ id: 5, title: "Gone" })]);
  fireEvent.click(screen.getByRole("button", { name: "Delete rating: Gone" }));
  fireEvent.click(await screen.findByRole("button", { name: "Delete" }));
  await waitFor(() => expect(removeRating).toHaveBeenCalledWith(5, "movie"));
  expect(useToast().showSuccess).toHaveBeenCalledWith("Removed your rating of Gone");
});

// A fresh render: a second Popconfirm in one jsdom render meets the first
// one's leave animation, which never finishes there.
it("reports a failed delete", async () => {
  removeRating.mockRejectedValueOnce(new Error("offline"));
  setup([rating({ id: 5, title: "Gone" })]);
  fireEvent.click(screen.getByRole("button", { name: "Delete rating: Gone" }));
  fireEvent.click(await screen.findByRole("button", { name: "Delete" }));
  await waitFor(() => expect(useToast().showError).toHaveBeenCalled());
  expect(useToast().showSuccess).not.toHaveBeenCalled();
});

it("shows an error with Retry when ratings never loaded, not the empty state", () => {
  setup([], { hasLoaded: false, error: new Error("offline") });
  expect(screen.queryByText(/No ratings yet/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Retry/ }));
  expect(reload).toHaveBeenCalled();
});

it("points an empty page at the rate queue when watched titles wait for a rating", () => {
  setup([], {
    watched: [{ id: 9, type: "movie", title: "Seen", posterPath: null, voteAverage: 0, watchedAt: "2026-01-01T00:00:00Z" }],
  });
  expect(screen.getByRole("link", { name: "Rate what you've watched (1)" })).toHaveAttribute("href", "/watched/rate");
});

it("points an empty page at the welcome page when nothing is watched", () => {
  setup([]);
  expect(screen.getByRole("link", { name: "Rate popular titles" })).toHaveAttribute("href", "/welcome");
});
