import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TestRouter } from "../../testUtils/TestRouter";
import { getRewatches } from "../../api/userApi";
import { useAppContext } from "../../context/useAppContext";
import { RewatchesContext } from "../../context/RewatchesContext";
import { useWatchedContext } from "../../context/WatchedContext";
import { downloadLetterboxd } from "../../utils/letterboxdExport";
import type { RewatchDTO } from "../../types/domain";
import type { WatchedEntry } from "../../types";
import WatchedPage from "../WatchedPage";

// rewatches on the Watched page: the count, what unmarking takes with it, and
// the Letterboxd file.

jest.mock("../../api/userApi", () => ({ ...jest.requireActual("../../api/userApi"), getRewatches: jest.fn() }));
jest.mock("../../context/useAppContext", () => ({ useAppContext: jest.fn() }));
jest.mock("../../context/WatchedContext", () => ({ useWatchedContext: jest.fn() }));
jest.mock("../../components/RateQueuePrompt", () => ({ RateQueuePrompt: () => null }));
jest.mock("../../utils/letterboxdExport", () => ({ ...jest.requireActual("../../utils/letterboxdExport"), downloadLetterboxd: jest.fn() }));
const mockToast = { showSuccess: jest.fn(), showError: jest.fn(), showInfo: jest.fn() };
jest.mock("../../hooks/useToast", () => ({ useToast: () => mockToast }));

jest.setTimeout(20_000);

const HEAT: WatchedEntry = {
  id: 949, type: "movie", title: "Heat", posterPath: null, voteAverage: 8, watchedAt: "2019-05-04T12:00:00Z", watchedTz: "",
};
const PULP: WatchedEntry = { ...HEAT, id: 680, title: "Pulp Fiction" };
const REWATCH: RewatchDTO = {
  id: 1, mediaId: 949, mediaType: "movie", watchedAt: "2024-01-01T12:00:00Z", watchedTz: "", runtimeMinutes: null, platform: null,
};
const removeFromWatched = jest.fn();

function setup(hasLoaded = true) {
  removeFromWatched.mockResolvedValue(undefined);
  (useAppContext as jest.Mock).mockReturnValue({
    watchedList: [HEAT, PULP], allRatings: {}, removeFromWatched, clearAllWatched: jest.fn(), getRating: () => null,
  });
  (useWatchedContext as jest.Mock).mockReturnValue({
    isLoading: false, hasLoaded: true, error: null, reload: jest.fn(), removeMany: jest.fn(),
  });
  const rewatches = hasLoaded ? [REWATCH, { ...REWATCH, id: 2, watchedAt: "2022-01-01T12:00:00Z" }] : [];
  const value = {
    rewatches, hasLoaded, request: jest.fn(), countFor: async () => 0,
    rewatchesOf: (id: number) => rewatches.filter((r) => r.mediaId === id),
  };
  render(
    <TestRouter initialEntries={["/watched"]}>
      <RewatchesContext.Provider value={value as never}><WatchedPage /></RewatchesContext.Provider>
    </TestRouter>,
  );
}

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
  window.scrollTo = jest.fn();
});
afterEach(() => { sessionStorage.clear(); });

it("shows the count and the viewings only on a rewatched title", () => {
  setup();
  expect(screen.getByText("Watched 3 times")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Viewings: Heat" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Viewings: Pulp Fiction" })).toBeNull();
  expect(screen.getByRole("button", { name: "Log a rewatch: Pulp Fiction" })).toBeInTheDocument();
});

it("says how many rewatches go with an unmarked title", async () => {
  setup();
  fireEvent.click(screen.getByRole("button", { name: "Mark as unwatched: Heat" }));
  expect(await screen.findByText("Mark as unwatched? Also removes 2 rewatches.")).toBeInTheDocument();
  expect(removeFromWatched).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Mark Unwatched" }));
  await waitFor(() => expect(removeFromWatched).toHaveBeenCalledWith(949, "movie"));
});

it("puts the rewatches in the Letterboxd file, read first when they hadn't loaded", async () => {
  (getRewatches as jest.Mock).mockResolvedValueOnce([REWATCH]).mockRejectedValueOnce(new Error("down"));
  setup(false);
  const exportIt = async () => {
    fireEvent.click(screen.getByRole("button", { name: /Export/ }));
    fireEvent.click(await screen.findByText("Letterboxd (movies)"));
  };
  await exportIt();
  await waitFor(() => expect(downloadLetterboxd).toHaveBeenCalledWith([HEAT, PULP], {}, [REWATCH]));
  await exportIt();
  await waitFor(() => expect(mockToast.showError).toHaveBeenCalledWith(expect.stringContaining("nothing was exported")));
  expect(downloadLetterboxd).toHaveBeenCalledTimes(1);
});

it.each([
  [true, "Also removes 2 rewatches. This can't be undone."],
  [false, "Also removes any rewatches of them. This can't be undone."],
])("the bulk remove warns about rewatches (loaded: %s)", async (hasLoaded, warning) => {
  setup(hasLoaded);
  fireEvent.click(screen.getByRole("button", { name: /(^| )Select$/ }));
  fireEvent.click(screen.getByRole("button", { name: /^Select all/ }));
  fireEvent.click(screen.getByRole("button", { name: /(^| )Remove$/ }));
  expect(await screen.findByText("Remove 2 titles from your watched history?")).toBeInTheDocument();
  expect(screen.getByText(warning)).toBeInTheDocument();
});
