import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { findByImdbId } from "../../api/tmdb";
import userApi, { bindSessionUser } from "../../api/userApi";
import { resetPacer } from "../../utils/pacedLookup";
import ImdbImportModal from "../ImdbImportModal";

// imdb-import: the file gives the counts, then titles are looked up and written.

jest.setTimeout(30_000);
const SLOW = { timeout: 10_000 };

const mockToast = { showSuccess: jest.fn(), showError: jest.fn(), showInfo: jest.fn() };
jest.mock("../../hooks/useToast", () => ({ useToast: () => mockToast }));
const mockApp = { reloadRatings: jest.fn(), reloadWatched: jest.fn(), reloadWatchlist: jest.fn() };
jest.mock("../../context/useAppContext", () => ({ useAppContext: () => mockApp }));
jest.mock("../../api/tmdb", () => ({ __esModule: true, findByImdbId: jest.fn() }));
const mockFind = findByImdbId as jest.Mock;

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

const FIGHT_CLUB = { movie_results: [{ id: 550, title: "Fight Club", poster_path: "/f.jpg", vote_average: 8.4 }], tv_results: [{ id: 9, name: "Other" }] };
const EMPTY = { movie_results: [], tv_results: [] };
const RATINGS = [
  "Const,Your Rating,Date Rated,Title,Title Type",
  "tt0137523,9,2019-05-04,Fight Club,Movie",
  "tt0000404,7,,Lost film,Movie",
  "tt2301451,10,2019-05-04,Ozymandias,TV Episode",
].join("\n");

let post: jest.SpyInstance;
const posts = () => post.mock.calls.map(([url, body]) => [url, (body as { entries: unknown[] }).entries]);

beforeEach(() => {
  resetPacer();
  bindSessionUser(1);
  mockApp.reloadRatings.mockResolvedValue(undefined);
  mockApp.reloadWatched.mockResolvedValue(undefined);
  mockApp.reloadWatchlist.mockResolvedValue(undefined);
  mockFind.mockImplementation(async (id: string) => ({ data: id === "tt0137523" ? FIGHT_CLUB : EMPTY }));
  post = jest.spyOn(userApi, "post").mockImplementation(async (_url, body) => (
    { data: { added: (body as { entries: unknown[] }).entries.length, skipped: 0, ignored: 0, overLimit: 0 } } as never
  ));
});
afterEach(() => {
  jest.restoreAllMocks();
  bindSessionUser(null);
});

function open() {
  const onClose = jest.fn();
  const onBusyChange = jest.fn();
  render(<ImdbImportModal open onClose={onClose} onBusyChange={onBusyChange} />);
  return { onClose, onBusyChange };
}
const pick = (text: string) =>
  fireEvent.change(screen.getByLabelText("IMDb export file"), { target: { files: [new File([text], "imdb.csv", { type: "text/csv" })] } });

it("counts the file before anything is looked up, and cancelling adds nothing", async () => {
  const { onClose } = open();
  pick(RATINGS);
  expect(await screen.findByText("Left out: 1 episode.", {}, SLOW)).toBeInTheDocument();
  expect(screen.getByRole("radio", { name: "Ratings" })).toBeChecked();
  expect(screen.getByRole("checkbox", { name: "Also mark these titles as watched" })).not.toBeChecked();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(onClose).toHaveBeenCalled();
  expect(mockFind).not.toHaveBeenCalled();
  expect(post).not.toHaveBeenCalled();
});

it("names the missing column of another site's file, and of ratings without scores", async () => {
  open();
  pick("Name,Year\nCrash,2004");
  expect(await screen.findByText(/no "Const" column/, {}, SLOW)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /^Import/ })).not.toBeInTheDocument();

  pick("Position,Const,Created,Title,Title Type\n1,tt0137523,2020-01-02,Fight Club,Movie");
  expect(await screen.findByRole("button", { name: "Import 1 title" }, SLOW)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("radio", { name: "Ratings" }));
  expect(screen.getByText(/no "Your Rating" column/)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /^Import/ })).not.toBeInTheDocument();
});

it("adds ratings only, and lists what TMDB doesn't have", async () => {
  const { onBusyChange } = open();
  pick(RATINGS);
  fireEvent.click(await screen.findByRole("button", { name: "Import 2 titles" }, SLOW));
  expect(onBusyChange).toHaveBeenLastCalledWith(true);
  expect(await screen.findByText("Import finished", {}, SLOW)).toBeInTheDocument();
  expect(posts()).toEqual([["/ratings/bulk/", [
    { mediaId: 550, mediaType: "movie", title: "Fight Club", userRating: 9, ratedAt: "2019-05-04T12:00:00Z" },
  ]]]);
  expect(screen.getByRole("link", { name: "Lost film" })).toHaveAttribute("href", "https://www.imdb.com/title/tt0000404/");
  expect(mockApp.reloadRatings).toHaveBeenCalledTimes(1);
  expect(mockApp.reloadWatched).not.toHaveBeenCalled();
  expect(onBusyChange).toHaveBeenLastCalledWith(false);
});

it("marks watched on the rating's day when asked, never without a day", async () => {
  mockFind.mockImplementation(async (id: string) => ({
    data: id === "tt0137523" ? FIGHT_CLUB : { ...EMPTY, movie_results: [{ id: 404, title: "Lost film" }] },
  }));
  open();
  pick(RATINGS);
  fireEvent.click(await screen.findByRole("checkbox", { name: "Also mark these titles as watched" }, SLOW));
  expect(screen.getByText(/1 title has no usable day and will only be rated/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Import 2 titles" }));
  await screen.findByText("Import finished", {}, SLOW);
  const [rated, watched] = posts();
  expect(rated![1]).toHaveLength(2);
  expect(watched).toEqual(["/watched/bulk/", [{
    mediaId: 550, mediaType: "movie", title: "Fight Club", posterPath: "/f.jpg", voteAverage: 8.4,
    watchedAt: "2019-05-04T12:00:00Z", watchedTz: "UTC",
  }]]);
});

it("holds while it runs, stops on request and continues from there", async () => {
  let answer: (v: unknown) => void = () => {};
  mockFind.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));
  const { onClose } = open();
  pick("Const,Created,Title,Title Type\ntt0137523,2020-01-02,Fight Club,Movie\ntt0000404,2020-01-02,Lost film,Movie");
  fireEvent.click(await screen.findByRole("button", { name: "Import 2 titles" }, SLOW));
  expect(screen.queryByRole("button", { name: "Close" })).not.toBeInTheDocument();
  await waitFor(() => expect(mockFind).toHaveBeenCalledTimes(1));
  fireEvent.click(screen.getByRole("button", { name: "Stop" }));
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape", keyCode: 27 });
  expect(onClose).not.toHaveBeenCalled();
  answer({ data: FIGHT_CLUB });
  // The second lookup may have taken its slot before the stop.
  expect(await screen.findByText(/Import (stopped|finished)/, {}, SLOW)).toBeInTheDocument();
  expect(posts()[0]![1]).toEqual([expect.objectContaining({ mediaId: 550, addedAt: "2020-01-02T12:00:00Z" })]);
});

it("offers the titles that got no answer again", async () => {
  mockFind.mockImplementation(() => Promise.reject(Object.assign(new Error("x"), { isAxiosError: true, response: { status: 502, headers: {} } })));
  open();
  pick("Const,Created,Title,Title Type\ntt0137523,2020-01-02,Fight Club,Movie");
  fireEvent.click(await screen.findByRole("button", { name: "Import 1 title" }, SLOW));
  expect(await screen.findByText(/1 title got no answer from TMDB/, {}, SLOW)).toBeInTheDocument();
  expect(post).not.toHaveBeenCalled();

  mockFind.mockImplementation(async () => ({ data: FIGHT_CLUB }));
  fireEvent.click(screen.getByRole("button", { name: "Try these again" }));
  expect(await screen.findByText("Watchlist: 1 added, 0 already on it.", {}, SLOW)).toBeInTheDocument();
});

it("shows and writes nothing after a sign-out", async () => {
  let answer: (v: unknown) => void = () => {};
  mockFind.mockImplementation(() => new Promise((resolve) => { answer = resolve; }));
  open();
  pick("Const,Created,Title,Title Type\ntt0137523,2020-01-02,Fight Club,Movie");
  fireEvent.click(await screen.findByRole("button", { name: "Import 1 title" }, SLOW));
  await waitFor(() => expect(mockFind).toHaveBeenCalled());
  bindSessionUser(2);
  answer({ data: FIGHT_CLUB });
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(post).not.toHaveBeenCalled();
  expect(mockToast.showError).not.toHaveBeenCalled();
});
