import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AxiosError, AxiosHeaders } from "axios";
import userApi, { bindSessionUser } from "../../api/userApi";
import TmdbImportModal from "../TmdbImportModal";

// tmdb-library-import: read every page, show what was found, write only on
// confirmation through the add-only bulk endpoints.

jest.setTimeout(30_000);
const SLOW = { timeout: 10_000 };

const mockToast = { showSuccess: jest.fn(), showError: jest.fn(), showInfo: jest.fn() };
jest.mock("../../hooks/useToast", () => ({ useToast: () => mockToast }));
const mockApp = {
  getRating: jest.fn(),
  watchlist: [] as { id: number; type: string }[],
  reloadRatings: jest.fn(),
  reloadWatchlist: jest.fn(),
};
jest.mock("../../context/useAppContext", () => ({ useAppContext: () => mockApp }));
// The real reader, without its one-second waits.
const mockWaits: number[] = [];
jest.mock("../../utils/tmdbLibraryReader", () => {
  const actual = jest.requireActual("../../utils/tmdbLibraryReader");
  return {
    ...actual,
    readTmdbLibrary: (read: unknown, options: object) =>
      actual.readTmdbLibrary(read, { ...options, sleep: async (ms: number) => { mockWaits.push(ms); } }),
  };
});

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

type Kind = "rated_movies" | "rated_tv" | "watchlist_movies" | "watchlist_tv";
const title = (mediaId: number, kind: Kind) => ({
  mediaId,
  mediaType: kind.endsWith("tv") ? "tv" : "movie",
  title: `T${mediaId}`,
  posterPath: `/p${mediaId}.jpg`,
  voteAverage: 7.5,
  ...(kind.startsWith("rated") ? { userRating: 8 } : {}),
});

function httpError(status: number, retryAfter?: string): AxiosError {
  const headers = new AxiosHeaders(retryAfter === undefined ? {} : { "retry-after": retryAfter });
  return new AxiosError("failed", undefined, undefined, undefined, {
    status, statusText: "", headers, config: { headers: new AxiosHeaders() }, data: {},
  });
}

/** Titles per kind, two pages for rated movies. */
const LIBRARY: Record<Kind, number[][]> = {
  rated_movies: [[1, 2], [3]],
  rated_tv: [[10]],
  watchlist_movies: [[20, 21]],
  watchlist_tv: [[]],
};

let get: jest.SpyInstance;
let post: jest.SpyInstance;
const asked = () => get.mock.calls.map(([, config]) => `${config.params.kind}:${config.params.page}`);

beforeEach(() => {
  mockWaits.length = 0;
  mockApp.getRating.mockReturnValue(null);
  mockApp.watchlist = [];
  mockApp.reloadRatings.mockResolvedValue(undefined);
  mockApp.reloadWatchlist.mockResolvedValue(undefined);
  bindSessionUser(1);
  get = jest.spyOn(userApi, "get").mockImplementation(async (_url, config) => {
    const { kind, page } = (config as { params: { kind: Kind; page: number } }).params;
    const pages = LIBRARY[kind];
    return { data: { page, totalPages: pages.length, items: pages[page - 1]!.map((id) => title(id, kind)) } } as never;
  });
  post = jest.spyOn(userApi, "post").mockImplementation(async (_url, body) => (
    { data: { added: (body as { entries: unknown[] }).entries.length, skipped: 0, ignored: 0, overLimit: 0 } } as never
  ));
});
afterEach(() => {
  jest.restoreAllMocks();
  bindSessionUser(null);
});

function open(props: Partial<React.ComponentProps<typeof TmdbImportModal>> = {}) {
  const onClose = jest.fn();
  const onBusyChange = jest.fn();
  render(<TmdbImportModal open onClose={onClose} onBusyChange={onBusyChange} {...props} />);
  return { onClose, onBusyChange };
}

const start = () => fireEvent.click(screen.getByRole("button", { name: "Read my TMDB library" }));

it("asks nothing until the user starts, and declining is one click", () => {
  const { onClose } = open();
  expect(get).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Not now" }));
  expect(onClose).toHaveBeenCalled();
  expect(get).not.toHaveBeenCalled();
  expect(post).not.toHaveBeenCalled();
});

it("reads every kind and page, then shows what was found before writing anything", async () => {
  open();
  start();
  expect(await screen.findByText("4 ratings and 2 watchlist titles", {}, SLOW)).toBeInTheDocument();
  expect(asked()).toEqual(["rated_movies:1", "rated_movies:2", "rated_tv:1", "watchlist_movies:1", "watchlist_tv:1"]);
  expect(post).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Import 6 titles" })).toBeEnabled();
});

it("confirming adds ratings and watchlist through the bulk endpoints, reloads both and closes", async () => {
  const { onClose, onBusyChange } = open();
  start();
  fireEvent.click(await screen.findByRole("button", { name: "Import 6 titles" }, SLOW));
  await waitFor(() => expect(mockToast.showSuccess).toHaveBeenCalled(), SLOW);
  expect(post).toHaveBeenCalledTimes(2);
  const [ratingsUrl, ratingsBody] = post.mock.calls[0]!;
  const [watchlistUrl, watchlistBody] = post.mock.calls[1]!;
  expect(ratingsUrl).toBe("/ratings/bulk/");
  expect(ratingsBody.entries).toEqual([1, 2, 3, 10].map((id) => (
    { mediaId: id, mediaType: id === 10 ? "tv" : "movie", title: `T${id}`, userRating: 8 }
  )));
  expect(watchlistUrl).toBe("/watchlist/bulk/");
  expect(watchlistBody.entries).toEqual([20, 21].map((id) => (
    { mediaId: id, mediaType: "movie", title: `T${id}`, posterPath: `/p${id}.jpg`, voteAverage: 7.5 }
  )));
  // Ratings only: never marked watched.
  expect(post.mock.calls.some(([url]) => String(url).includes("watched"))).toBe(false);
  expect(mockToast.showSuccess).toHaveBeenCalledWith(
    "Import complete. Ratings: 4 added, 0 already rated. Watchlist: 2 added, 0 already on it.",
  );
  expect(mockApp.reloadRatings).toHaveBeenCalledTimes(1);
  expect(mockApp.reloadWatchlist).toHaveBeenCalledTimes(1);
  expect(onBusyChange).toHaveBeenCalledWith(true);
  expect(onBusyChange).toHaveBeenLastCalledWith(false);
  expect(onClose).toHaveBeenCalled();
});

it("says how many are already in the library, and reports them as already present", async () => {
  mockApp.getRating.mockImplementation((id: number) => (id === 1 ? { userRating: 6 } : null));
  mockApp.watchlist = [{ id: 20, type: "movie" }];
  post.mockImplementation(async (_url, body) => {
    const n = (body as { entries: unknown[] }).entries.length;
    return { data: { added: n - 1, skipped: 1, ignored: 0, overLimit: 0 } } as never;
  });
  open();
  start();
  expect(await screen.findByText(/left unchanged: 1 rating, 1 watchlist title\./, {}, SLOW)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Import 6 titles" }));
  await waitFor(() => expect(mockToast.showSuccess).toHaveBeenCalledWith(
    "Import complete. Ratings: 3 added, 1 already rated. Watchlist: 1 added, 1 already on it.",
  ), SLOW);
});

it("a library limit keeps the dialog open and says so", async () => {
  post.mockImplementation(async (url) => (
    { data: String(url).includes("ratings") ? { added: 1, skipped: 0, ignored: 0, overLimit: 3 }
      : { added: 2, skipped: 0, ignored: 0, overLimit: 0 } } as never
  ));
  const { onClose } = open();
  start();
  fireEvent.click(await screen.findByRole("button", { name: "Import 6 titles" }, SLOW));
  await waitFor(() => expect(mockToast.showError).toHaveBeenCalledWith(
    "Import finished. Ratings: 1 added, 0 already rated, 3 not added: ratings are full. Watchlist: 2 added, 0 already on it.",
  ), SLOW);
  expect(onClose).not.toHaveBeenCalled();
});

it("waits out a 429 for the time it states and goes on", async () => {
  get.mockRejectedValueOnce(httpError(429, "4"));
  open();
  start();
  expect(await screen.findByRole("button", { name: "Import 6 titles" }, SLOW)).toBeInTheDocument();
  expect(mockWaits[0]).toBe(4000);
});

it("a failed page writes nothing and Retry goes on from that page", async () => {
  get.mockImplementationOnce(async () => ({ data: { page: 1, totalPages: 2, items: [title(1, "rated_movies"), title(2, "rated_movies")] } }) as never);
  get.mockRejectedValueOnce(httpError(502));
  open();
  start();
  expect(await screen.findByText("Couldn't read your TMDB library. Nothing was imported.", {}, SLOW)).toBeInTheDocument();
  expect(screen.getByText(/Nothing was added/)).toBeInTheDocument();
  expect(post).not.toHaveBeenCalled();
  get.mockClear();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(await screen.findByRole("button", { name: "Import 6 titles" }, SLOW)).toBeInTheDocument();
  expect(asked()[0]).toBe("rated_movies:2"); // page 1 isn't read again
});

it("a refused connection says to reconnect and offers no Retry", async () => {
  get.mockRejectedValueOnce(httpError(409));
  const onConnectionRefused = jest.fn();
  open({ onConnectionRefused });
  start();
  expect(await screen.findByText(/Reconnect in Edit Profile/, {}, SLOW)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  expect(post).not.toHaveBeenCalled();
  // So Edit Profile's TMDB status shows "Needs reconnecting" behind this dialog.
  expect(onConnectionRefused).toHaveBeenCalledTimes(1);
});

it("other read failures don't report the connection as refused", async () => {
  get.mockRejectedValueOnce(httpError(502));
  const onConnectionRefused = jest.fn();
  open({ onConnectionRefused });
  start();
  expect(await screen.findByRole("button", { name: "Retry" }, SLOW)).toBeInTheDocument();
  expect(onConnectionRefused).not.toHaveBeenCalled();
});

it("cancelling while reading stops the read and writes nothing", async () => {
  let release: (v: unknown) => void = () => {};
  get.mockImplementationOnce(() => new Promise((resolve) => { release = resolve; }) as never);
  const { onClose } = open();
  start();
  fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
  expect(onClose).toHaveBeenCalled();
  await act(async () => {
    release({ data: { page: 1, totalPages: 5, items: [title(1, "rated_movies")] } });
  });
  expect(get).toHaveBeenCalledTimes(1);
  expect(post).not.toHaveBeenCalled();
});

it("closing the summary without confirming adds nothing", async () => {
  const { onClose } = open();
  start();
  await screen.findByRole("button", { name: "Import 6 titles" }, SLOW);
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(onClose).toHaveBeenCalled();
  expect(post).not.toHaveBeenCalled();
});

it("a session that ends while reading stops the import without writing or a toast", async () => {
  let release: (v: unknown) => void = () => {};
  get.mockImplementationOnce(() => new Promise((resolve) => { release = resolve; }) as never);
  open();
  start();
  await waitFor(() => expect(get).toHaveBeenCalledTimes(1));
  act(() => bindSessionUser(2)); // signed out, and in as someone else, in this tab
  await act(async () => {
    release({ data: { page: 1, totalPages: 1, items: [title(1, "rated_movies")] } });
  });
  expect(get).toHaveBeenCalledTimes(1);
  expect(post).not.toHaveBeenCalled();
  expect(mockToast.showError).not.toHaveBeenCalled();
  expect(mockToast.showSuccess).not.toHaveBeenCalled();
});

it("a session that ends before the write sends nothing to the next account", async () => {
  open();
  start();
  const confirm = await screen.findByRole("button", { name: "Import 6 titles" }, SLOW);
  // The guard is taken at the click; the session ends while the ratings chunk is in flight.
  post.mockImplementationOnce(async () => {
    bindSessionUser(2);
    return { data: { added: 4, skipped: 0, ignored: 0, overLimit: 0 } } as never;
  });
  fireEvent.click(confirm);
  await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
  await act(async () => {
    await Promise.resolve(); // lets the ratings chunk settle
  });
  expect(post).toHaveBeenCalledTimes(1); // the watchlist chunk never goes out
  expect(mockToast.showError).not.toHaveBeenCalled();
  expect(mockToast.showSuccess).not.toHaveBeenCalled();
});

it("an empty TMDB account has nothing to import", async () => {
  get.mockImplementation(async (_url, config) => (
    { data: { page: (config as { params: { page: number } }).params.page, totalPages: 1, items: [] } } as never
  ));
  open();
  start();
  expect(await screen.findByText(/nothing to import/, {}, SLOW)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /^Import / })).toBeNull();
});
