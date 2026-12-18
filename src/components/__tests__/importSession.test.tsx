import React from "react";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import userApi, { bindSessionUser } from "../../api/userApi";
import CSVUploadModal from "../CSVUploadModal";
import CSVListImportModal from "../lists/CSVListImportModal";
import CSVImportAllModal from "../lists/CSVImportAllModal";
import { lookupImportPosters } from "../../utils/importPosters";
import type { BackupContents } from "../../utils/backup";
import type { AccountSnapshot } from "../../utils/backupDiff";
import { useEpisodeProgressChanged } from "../../hooks/useEpisodeProgress";
import { personLabel } from "../../utils/personLabel";
import { parseBackupCSV } from "../../utils/csvParse";
import { fetchMoviePoster } from "../../api/tmdb";
import { resetPacer } from "../../utils/pacedLookup";
import * as exportUtils from "../../utils/export";

// data-backup: an import ends with the session that started it, and its
// dialog can't be closed while it runs.

// antd modals with a table render slowly under jsdom.
jest.setTimeout(30_000);
/** Under the full suite's load these dialogs can take seconds to settle. */
const SLOW = { timeout: 10_000 };

const mockToast = { showSuccess: jest.fn(), showError: jest.fn(), showInfo: jest.fn() };
jest.mock("../../hooks/useToast", () => ({ useToast: () => mockToast }));

const mockApp = {
  reloadWatched: jest.fn(async () => undefined),
  reloadWatchlist: jest.fn(async () => undefined),
  reloadRatings: jest.fn(async () => undefined),
};
jest.mock("../../context/useAppContext", () => ({ useAppContext: () => mockApp }));

const mockLists = { lists: [{ id: 7, name: "Faves", items: [] }], reloadLists: jest.fn(async () => undefined), createList: jest.fn() };
jest.mock("../../context/useListsContext", () => ({ useListsContext: () => mockLists }));

jest.mock("../../utils/importPosters", () => ({
  ...jest.requireActual("../../utils/importPosters"),
  lookupImportPosters: jest.fn(),
}));
const lookup = lookupImportPosters as jest.MockedFunction<typeof lookupImportPosters>;
const realLookup = (jest.requireActual("../../utils/importPosters") as typeof import("../../utils/importPosters"))
  .lookupImportPosters;

jest.mock("../../api/tmdb", () => ({ __esModule: true, fetchMoviePoster: jest.fn(), fetchTVPoster: jest.fn() }));
const moviePoster = fetchMoviePoster as jest.Mock;

const mockBackup: BackupContents = {
  version: 3,
  watchlist: [{ mediaId: 1, type: "movie", title: "A", posterPath: null, voteAverage: 7 }],
  watched: [{ mediaId: 2, type: "movie", title: "B", posterPath: null, voteAverage: 7 }],
  ratings: [],
  lists: [{ name: "Faves", entries: [{ mediaId: 3, type: "movie", title: "C", posterPath: null, voteAverage: 7 }] }],
  followed: [{ personId: 287, name: "Brad Pitt", profilePath: null }],
  episodeProgress: [],
  muted: [],
  dismissed: [],
  hiddenPeople: [],
  rewatches: [],
  followedStudios: [],
  services: [],
  didntFinish: [],
} as unknown as BackupContents;
// Plain functions, not jest.fn(impl): CRA's resetMocks clears those before each test.
jest.mock("jszip", () => ({ __esModule: true, default: { loadAsync: async () => ({}) } }));
jest.mock("../../utils/backup", () => ({
  ...jest.requireActual("../../utils/backup"),
  checkBackupFileSize: () => undefined,
  checkBackupZipSize: () => undefined,
  readBackupZip: () => mockReadZip(),
}));
// Swapped by the latest-pick test; every other test reads mockBackup.
let mockReadZip: () => Promise<BackupContents> = async () => mockBackup;
// backup-diff: the account read behind the comparison. An empty account by
// default, so every restore test runs the path users take (everything
// picked); the fallback tests make it fail.
const EMPTY_ACCOUNT: AccountSnapshot = {
  watchlist: [], watched: [], ratings: [], didntFinish: [], lists: [], followed: [], episodeProgress: [],
  muted: [], dismissed: [], rewatches: [], hiddenPeople: [], followedStudios: [], services: [],
};
const emptySnapshot = async () => EMPTY_ACCOUNT;
const noSnapshot = () => Promise.reject(new Error("offline"));
let mockSnapshot: () => Promise<AccountSnapshot> = emptySnapshot;
jest.mock("../../utils/backupDiff", () => ({
  ...jest.requireActual("../../utils/backupDiff"),
  readAccountSnapshot: () => mockSnapshot(),
}));

const CSV = "id,title\n550,Fight Club\n13,Forrest Gump\n";

/** Lookups that resolve only when the test says so, to sign out in between. */
function pendingLookups() {
  let finish: () => void = () => undefined;
  lookup.mockImplementation(
    (rows) => new Promise((resolve) => {
      finish = () => resolve({ found: rows.map(() => ({ posterPath: "/p.jpg", voteAverage: 7 })), missing: 0, failed: 0 });
    }),
  );
  return () => finish();
}

/** The restore button once the comparison settled: "Restore N picked", or
 *  "Import All" when the account couldn't be read. */
const RESTORE = /^(Restore \d+ picked|Import All)$/;
async function importAllButton() {
  await waitFor(() => expect(screen.getByRole("button", { name: RESTORE })).toBeEnabled(), SLOW);
  return screen.getByRole("button", { name: RESTORE });
}

async function pickFile(name: string, content: string) {
  const input = screen.getByLabelText(/file to import/i);
  fireEvent.change(input, { target: { files: [new File([content], name)] } });
}

beforeAll(() => {
  // antd's Table reads it; jsdom doesn't have it.
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

let post: jest.SpyInstance;
beforeEach(() => {
  for (const f of [mockApp.reloadWatched, mockApp.reloadWatchlist, mockApp.reloadRatings, mockLists.reloadLists]) {
    f.mockResolvedValue(undefined);
  }
  // A real signed-in tab: the stored account is the bound one. Without it every
  // request is refused as "another tab changed the account", which now ends the run.
  mockSnapshot = emptySnapshot;
  localStorage.setItem("cinedb_user", JSON.stringify({ id: 1 }));
  bindSessionUser(1);
  post = jest.spyOn(userApi, "post").mockImplementation(async (_url, body) => (
    { data: { added: (body as { entries?: unknown[] })?.entries?.length ?? 0, skipped: 0, ignored: 0, overLimit: 0 } } as never
  ));
});
afterEach(() => {
  post.mockRestore();
  bindSessionUser(null);
  localStorage.removeItem("cinedb_user");
});

describe.each([
  ["watched CSV", () => <CSVUploadModal open onClose={jest.fn()} />, "Fight Club"],
  ["list CSV", () => <CSVListImportModal open onClose={jest.fn()} lockedListId={7} />, "Fight Club"],
])("%s import", (_label, renderModal, previewText) => {
  async function startImport() {
    const finish = pendingLookups();
    render(renderModal());
    await pickFile("rows.csv", CSV);
    await screen.findAllByText(previewText, {}, SLOW);
    fireEvent.click(screen.getByRole("button", { name: /import/i }));
    await waitFor(() => expect(lookup).toHaveBeenCalled(), SLOW);
    return finish;
  }

  it("writes nothing and shows nothing after a sign-out mid-import", async () => {
    const finish = await startImport();
    act(() => bindSessionUser(2)); // signed out, and in as someone else, in this tab
    await act(async () => finish());

    expect(post).not.toHaveBeenCalled();
    expect(mockToast.showSuccess).not.toHaveBeenCalled();
    expect(mockToast.showError).not.toHaveBeenCalled();
    expect(mockToast.showInfo).not.toHaveBeenCalled();
  });

  it("changes no dialog state when the lookups end after a sign-out", async () => {
    let finish: () => void = () => undefined;
    lookup.mockImplementation((rows, onProgress) => new Promise((resolve) => {
      onProgress?.(1, rows.length);
      finish = () => resolve({ found: rows.map(() => ({ posterPath: "/p.jpg", voteAverage: 7 })), missing: 0, failed: 0 });
    }));
    render(renderModal());
    await pickFile("rows.csv", CSV);
    await screen.findAllByText(previewText, {}, SLOW);
    fireEvent.click(screen.getByRole("button", { name: /import/i }));
    expect(await screen.findByText("Looking up posters: 1 / 2", {}, SLOW)).toBeInTheDocument();
    act(() => bindSessionUser(2));
    await act(async () => finish());

    // The progress line was never cleared: nothing ran after the lookups.
    expect(screen.getByText("Looking up posters: 1 / 2")).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it("stops its lookups once the session has ended", async () => {
    await startImport();
    const shouldStop = lookup.mock.calls[0]![2]!;
    expect(shouldStop()).toBe(false);
    bindSessionUser(2);
    expect(shouldStop()).toBe(true);
  });

  it("can't be closed while running, and can once it finishes", async () => {
    const finish = await startImport();
    expect(screen.queryByRole("button", { name: /close/i })).toBeNull();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await act(async () => finish());
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1), SLOW);
  });
});

describe.each([
  ["watched CSV", () => <CSVUploadModal open onClose={jest.fn()} />],
  ["list CSV", () => <CSVListImportModal open onClose={jest.fn()} lockedListId={7} />],
])("%s file that can't be read", (_label, renderModal) => {
  it("says so instead of showing nothing", async () => {
    const read = jest.spyOn(FileReader.prototype, "readAsText").mockImplementation(function (this: FileReader) {
      this.onerror?.(new ProgressEvent("error") as ProgressEvent<FileReader>);
    });
    render(renderModal());
    await pickFile("rows.csv", CSV);
    expect(await screen.findByText("Couldn't read that file.", {}, SLOW)).toBeInTheDocument();
    read.mockRestore();
  });
});

describe("watched CSV import keeps the export's extra columns", () => {
  it("sends runtime and platform, and prefers the row's poster", async () => {
    // The final values per row (lookupImportPosters keeps the file's poster).
    lookup.mockResolvedValue({ found: [{ posterPath: "/own.jpg", voteAverage: 8 }, { posterPath: "/lookup2.jpg", voteAverage: 6 }], missing: 0, failed: 0 });
    render(<CSVUploadModal open onClose={jest.fn()} />);
    await pickFile("watched.csv",
      "title,type,tmdb_id,watched_at,runtime_minutes,platform,poster_path\n" +
      "Fight Club,movie,550,2024-01-02T10:00:00Z,139,Netflix,/own.jpg\n" +
      "Forrest Gump,movie,13,,,,\n");
    await screen.findAllByText("Fight Club", {}, SLOW);
    fireEvent.click(screen.getByRole("button", { name: /import/i }));
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1), SLOW);
    const { entries } = post.mock.calls[0]![1] as { entries: Array<Record<string, unknown>> };
    expect(lookup.mock.calls[0]![0][0]).toMatchObject({ mediaId: 550, posterPath: "/own.jpg" });
    expect(entries[0]).toMatchObject({ mediaId: 550, runtimeMinutes: 139, platform: "Netflix", posterPath: "/own.jpg" });
    expect(entries[1]).toMatchObject({ mediaId: 13, posterPath: "/lookup2.jpg" });
    expect(entries[1]).not.toHaveProperty("runtimeMinutes");
    expect(entries[1]).not.toHaveProperty("platform");
  });
});

describe("backup restore", () => {
  async function startRestore() {
    const finish = pendingLookups();
    render(<CSVImportAllModal open onClose={jest.fn()} />);
    await pickFile("backup.zip", "zip");
    fireEvent.click(await importAllButton());
    await waitFor(() => expect(lookup).toHaveBeenCalled(), SLOW);
    return finish;
  }

  it("sends no watchlist, watched, list or follow write after a sign-out mid-restore", async () => {
    const finish = await startRestore();
    act(() => bindSessionUser(2));
    await act(async () => finish());

    expect(post).not.toHaveBeenCalled();
    expect(mockLists.createList).not.toHaveBeenCalled();
    expect(mockApp.reloadWatchlist).not.toHaveBeenCalled();
    expect(mockToast.showSuccess).not.toHaveBeenCalled();
    expect(mockToast.showError).not.toHaveBeenCalled();
  });

  it("stops between sections when the session ends during one", async () => {
    const finish = await startRestore();
    post.mockImplementation(async (_url, body) => {
      bindSessionUser(2); // ends during the watchlist request
      return { data: { added: (body as { entries: unknown[] }).entries.length, skipped: 0, ignored: 0, overLimit: 0 } } as never;
    });
    await act(async () => finish());

    expect(post.mock.calls.map(([url]) => url)).toEqual(["/watchlist/bulk/"]);
    expect(mockToast.showSuccess).not.toHaveBeenCalled();
  });

  it("reports rows past a library limit, naming the full collection, as a failure", async () => {
    post.mockImplementation(async (url) => (
      { data: url === "/watched/bulk/"
        ? { added: 0, skipped: 0, ignored: 1, overLimit: 1 }
        : { added: 1, skipped: 0, ignored: 0, overLimit: 0 } } as never
    ));
    const finish = await startRestore();
    await act(async () => finish());

    expect(await screen.findByText(
      "Watched: 0 added, 0 skipped, 1 without a TMDB id, 1 not added: watched history is full", {}, SLOW,
    )).toBeInTheDocument();
    expect(mockToast.showError).toHaveBeenCalledWith("Import finished with some failures. See the details.");
  });

  it("counts a list it couldn't create as failed, even an empty one", async () => {
    const saved = mockBackup.lists;
    mockBackup.lists = [{ name: "Empty one", entries: [] }] as unknown as BackupContents["lists"];
    const get = jest.spyOn(userApi, "get").mockResolvedValue({ data: { results: [], next: null } } as never);
    mockLists.createList.mockRejectedValue(
      Object.assign(new Error("400"), { isAxiosError: true, response: { status: 400, data: { detail: "You can have at most 200 lists." } } }),
    );
    lookup.mockImplementation(async (rows) => ({ found: rows.map(() => ({ posterPath: null })), missing: rows.length, failed: 0 }));
    try {
      render(<CSVImportAllModal open onClose={jest.fn()} />);
      await pickFile("backup.zip", "zip");
      fireEvent.click(await importAllButton());
      expect(await screen.findByText(
        /Lists: .*1 list couldn't be created \(You can have at most 200 lists\.\)/, {}, SLOW,
      )).toBeInTheDocument();
      expect(mockToast.showError).toHaveBeenCalledWith("Import finished with some failures. See the details.");
      expect(mockToast.showSuccess).not.toHaveBeenCalled();
    } finally {
      mockBackup.lists = saved;
      get.mockRestore();
    }
  });

  it("restores the valid ratings when one is out of range, without reporting a failure", async () => {
    const saved = mockBackup.ratings;
    // data-backup: a bad rating is dropped by the parser, not sent to fail the chunk.
    mockBackup.ratings = parseBackupCSV(
      "tmdb_id,title,type,user_rating,review\n550,Fight Club,movie,9,great\n13,Forrest Gump,movie,11,\n603,The Matrix,movie,7.5,\n",
    );
    lookup.mockImplementation(async (rows) => ({ found: rows.map(() => ({ posterPath: "/p.jpg" })), missing: 0, failed: 0 }));
    try {
      render(<CSVImportAllModal open onClose={jest.fn()} />);
      await pickFile("backup.zip", "zip");
      fireEvent.click(await importAllButton());
      expect(await screen.findByText(/Ratings: 2 added/, {}, SLOW)).toBeInTheDocument();
      const ratingsCall = post.mock.calls.find(([url]) => url === "/ratings/bulk/");
      expect((ratingsCall![1] as { entries: { mediaId: number }[] }).entries.map((e) => e.mediaId)).toEqual([550, 603]);
      // (Other sections may fail here: the list mock creates nothing.)
      expect(screen.getByText(/Ratings: 2 added/).textContent).not.toMatch(/failed/);
    } finally {
      mockBackup.ratings = saved;
    }
  });

  it("can't be closed while running", async () => {
    await startRestore();
    expect(screen.queryByRole("button", { name: /close/i })).toBeNull();
  });

  // fix-components-sweep-f4
  it("reports itself busy to the dialog that opened it, and disables the file picker", async () => {
    const finish = pendingLookups();
    const onBusyChange = jest.fn();
    render(<CSVImportAllModal open onClose={jest.fn()} onBusyChange={onBusyChange} />);
    await pickFile("backup.zip", "zip");
    fireEvent.click(await importAllButton());
    await waitFor(() => expect(onBusyChange).toHaveBeenLastCalledWith(true), SLOW);
    expect(screen.getByLabelText(/file to import/i)).toBeDisabled();

    await act(async () => finish());
    await waitFor(() => expect(onBusyChange).toHaveBeenLastCalledWith(false), SLOW);
    expect(screen.getByLabelText(/file to import/i)).not.toBeDisabled();
  });

  it("reports an unexpected failure instead of throwing it", async () => {
    lookup.mockRejectedValue(new TypeError("boom"));
    render(<CSVImportAllModal open onClose={jest.fn()} />);
    await pickFile("backup.zip", "zip");
    fireEvent.click(await importAllButton());
    await waitFor(() => expect(mockToast.showError).toHaveBeenCalledWith("Import failed. Please try again."), SLOW);
    expect(screen.getByRole("button", { name: RESTORE })).not.toBeDisabled();
    expect(post).not.toHaveBeenCalled();
  });

  it("restores the file picked last when an earlier pick finishes reading after it", async () => {
    lookup.mockImplementation(async (rows) => ({ found: rows.map(() => ({ posterPath: "/p.jpg", voteAverage: 7 })), missing: 0, failed: 0 }));
    const later = { ...mockBackup, watchlist: [{ mediaId: 99, type: "movie", title: "Latest", posterPath: "/x.jpg", voteAverage: 7 }],
      watched: [], lists: [], followed: [] } as unknown as BackupContents;
    let finishFirst: (c: BackupContents) => void = () => undefined;
    const reads = [
      () => new Promise<BackupContents>((resolve) => { finishFirst = resolve; }),
      async () => later,
    ];
    mockReadZip = () => reads.shift()!();
    try {
      render(<CSVImportAllModal open onClose={jest.fn()} />);
      await pickFile("first.zip", "zip");
      await pickFile("second.zip", "zip");
      await importAllButton();
      await act(async () => finishFirst(mockBackup)); // the earlier pick lands last
      fireEvent.click(await importAllButton());
      await waitFor(() => expect(post).toHaveBeenCalled(), SLOW);
      const urls = post.mock.calls.map(([url]) => url);
      expect(urls).toEqual(["/watchlist/bulk/"]);
      expect((post.mock.calls[0]![1] as { entries: { mediaId: number }[] }).entries.map((e) => e.mediaId)).toEqual([99]);
    } finally {
      mockReadZip = async () => mockBackup;
    }
  });

  /** Restore `sections` through the real lookup over a mocked TMDB. */
  async function restoreWithRealLookup(sections: Partial<BackupContents>) {
    const saved = { ...mockBackup };
    Object.assign(mockBackup, { watchlist: [], watched: [], ratings: [], lists: [], followed: [], episodeProgress: [], muted: [], dismissed: [], hiddenPeople: [], followedStudios: [], services: [] }, sections);
    resetPacer();
    lookup.mockImplementation(realLookup);
    const get = jest.spyOn(userApi, "get").mockResolvedValue({ data: { results: [], next: null } } as never);
    mockLists.createList.mockImplementation(async (name: string) => ({ id: 70, name, items: [] }));
    try {
      render(<CSVImportAllModal open onClose={jest.fn()} />);
      await pickFile("backup.zip", "zip");
      fireEvent.click(await importAllButton());
      await screen.findByText(/Watchlist: /, {}, SLOW);
    } finally {
      Object.assign(mockBackup, saved);
      get.mockRestore();
    }
  }

  // data-backup: a row looked up for its poster keeps TMDB's score when the backup's is 0.
  it("keeps the looked-up score for a poster-less row whose backup score is 0", async () => {
    moviePoster.mockResolvedValue({ data: { poster_path: "/t.jpg", vote_average: 7.8 } });
    await restoreWithRealLookup({
      watchlist: parseBackupCSV(
        "tmdb_id,title,type,vote_average,poster_path\n1,A,movie,,\n2,B,movie,6.5,\n3,C,movie,,/own.jpg\n",
      ),
    });
    expect(moviePoster.mock.calls.map((c) => c[0])).toEqual([1, 2]);
    const call = post.mock.calls.find(([url]) => url === "/watchlist/bulk/");
    expect((call![1] as { entries: unknown[] }).entries).toEqual([
      expect.objectContaining({ mediaId: 1, posterPath: "/t.jpg", voteAverage: 7.8 }),
      expect.objectContaining({ mediaId: 2, posterPath: "/t.jpg", voteAverage: 6.5 }),
      expect.objectContaining({ mediaId: 3, posterPath: "/own.jpg", voteAverage: 0 }),
    ]);
  });

  it.each([1, 0])("with %s restored positions, tells episode progress listeners as many times", async (count) => {
    const changed = jest.fn();
    renderHook(() => useEpisodeProgressChanged(changed));
    moviePoster.mockResolvedValue({ data: { poster_path: "/t.jpg", vote_average: 5 } });
    await restoreWithRealLookup({
      watchlist: [{ mediaId: 1, type: "movie", title: "A", posterPath: "/p.jpg", voteAverage: 7 }],
      episodeProgress: [{ showId: 1396, season: 3, episode: 5 }].slice(0, count),
    } as unknown as Partial<BackupContents>);
    expect(changed).toHaveBeenCalledTimes(count);
  });

  // data-backup: one lookup per title, and the note counts titles.
  it("looks a title in several sections up once and counts it once", async () => {
    moviePoster.mockResolvedValue({ data: { poster_path: null, vote_average: 5 } });
    const row = () => ({ mediaId: 9, type: "movie", title: "Nine", posterPath: null, voteAverage: 0 });
    await restoreWithRealLookup({
      watchlist: [row()],
      watched: [row()],
      lists: [{ name: "One", entries: [row()] }, { name: "Two", entries: [row()] }],
    } as unknown as Partial<BackupContents>);
    expect(moviePoster).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(/^1 saved without a poster/, {}, SLOW)).toBeInTheDocument();
  });
});

describe("backup comparison", () => {
  const emptyAccount = EMPTY_ACCOUNT;
  const watchlistOnly = {
    ...mockBackup,
    watchlist: [1, 2, 3].map((id) => ({ mediaId: id, type: "movie", title: `Title ${id}`, posterPath: "/p.jpg", voteAverage: 7 })),
    watched: [{ mediaId: 4, type: "movie", title: "Seen", posterPath: "/p.jpg", voteAverage: 7 }],
    lists: [], followed: [],
  } as unknown as BackupContents;

  beforeEach(() => {
    lookup.mockImplementation(async (rows) => ({ found: rows.map(() => ({ posterPath: "/p.jpg", voteAverage: 7 })), missing: 0, failed: 0 }));
    mockReadZip = async () => watchlistOnly;
  });
  afterEach(() => {
    mockReadZip = async () => mockBackup;
  });

  const sentIds = (url: string) => {
    const call = post.mock.calls.find(([u]) => u === url);
    return call ? (call[1] as { entries: { mediaId: number }[] }).entries.map((e) => e.mediaId) : undefined;
  };

  async function openWatchlistSection() {
    render(<CSVImportAllModal open onClose={jest.fn()} />);
    await pickFile("backup.zip", "zip");
    fireEvent.click(await screen.findByText("Watchlist", {}, SLOW));
  }

  it("lists what the account lacks and restores only the picked rows", async () => {
    mockSnapshot = async () => ({
      ...emptyAccount, watchlist: [{ mediaId: 3, mediaType: "movie" }, { mediaId: 99, mediaType: "movie" }],
    });
    await openWatchlistSection();
    expect(await screen.findByText("2 of 2 to restore, 1 added since", {}, SLOW)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: /Title 2/ }));
    fireEvent.click(screen.getByRole("button", { name: "Restore 2 picked" }));
    await screen.findByText(/Watchlist: 1 added/, {}, SLOW);
    expect(sentIds("/watchlist/bulk/")).toEqual([1]);
    expect(sentIds("/watched/bulk/")).toEqual([4]);
  });

  it("sends nothing for a section with none picked", async () => {
    mockSnapshot = async () => emptyAccount;
    await openWatchlistSection();
    fireEvent.click(await screen.findByRole("button", { name: "Pick none in Watchlist" }, SLOW));
    fireEvent.click(screen.getByRole("button", { name: "Restore 1 picked" }));
    await screen.findByText(/Watched: 1 added/, {}, SLOW);
    expect(sentIds("/watchlist/bulk/")).toBeUndefined();
    expect(screen.queryByText(/Watchlist: /)).toBeNull();
  });

  it("offers Retry when the account can't be read, and restores the whole backup meanwhile", async () => {
    mockSnapshot = noSnapshot;
    render(<CSVImportAllModal open onClose={jest.fn()} />);
    await pickFile("backup.zip", "zip");
    expect(await screen.findByText("Couldn't compare this backup with your library.", {}, SLOW)).toBeInTheDocument();
    fireEvent.click(await importAllButton());
    await screen.findByText(/Watchlist: 3 added/, {}, SLOW);
    expect(sentIds("/watchlist/bulk/")).toEqual([1, 2, 3]);
  });

  it("shows the comparison with everything picked once Retry succeeds", async () => {
    mockSnapshot = noSnapshot;
    render(<CSVImportAllModal open onClose={jest.fn()} />);
    await pickFile("backup.zip", "zip");
    const retry = await screen.findByRole("button", { name: "Retry" }, SLOW);
    mockSnapshot = async () => emptyAccount;
    fireEvent.click(retry);
    expect(await screen.findByRole("button", { name: "Restore 4 picked" }, SLOW)).toBeEnabled();
  });

  it("restores list titles into the list the comparison paired, even if another list appeared since", async () => {
    const faves = (id: number, createdAt: string) => ({ id, name: "Faves", description: "", createdAt, items: [], ranked: false });
    mockReadZip = async () => mockBackup;
    mockSnapshot = async () => ({ ...emptyAccount, lists: [faves(7, "2024-02-01T00:00:00Z")] });
    // Another tab made an older "Faves" after the comparison: pairing afresh
    // would pick it (the oldest unmatched one).
    const get = jest.spyOn(userApi, "get").mockResolvedValue(
      { data: { results: [faves(8, "2023-01-01T00:00:00Z"), faves(7, "2024-02-01T00:00:00Z")], next: null } } as never,
    );
    try {
      render(<CSVImportAllModal open onClose={jest.fn()} />);
      await pickFile("backup.zip", "zip");
      fireEvent.click(await importAllButton());
      await screen.findByText(/Lists: /, {}, SLOW);
      const urls = post.mock.calls.map(([url]) => url);
      expect(urls).toContain("/lists/7/items/bulk/");
      expect(urls).not.toContain("/lists/8/items/bulk/");
      expect(mockLists.createList).not.toHaveBeenCalled();
    } finally {
      get.mockRestore();
    }
  });

  it("drops a comparison that lands after the session ended", async () => {
    let finish: (s: AccountSnapshot) => void = () => undefined;
    mockSnapshot = () => new Promise((resolve) => { finish = resolve; });
    render(<CSVImportAllModal open onClose={jest.fn()} />);
    await pickFile("backup.zip", "zip");
    await screen.findByText("Comparing with your library…", {}, SLOW);
    act(() => bindSessionUser(2));
    await act(async () => finish(emptyAccount));
    expect(screen.queryByRole("button", { name: /Restore \d+ picked/ })).toBeNull();
  });
});

describe("backup dialog and followed people", () => {
  it("opening it doesn't start the lazy followed-people fetch", async () => {
    const userApiModule = jest.requireActual("../../api/userApi") as typeof import("../../api/userApi");
    const fetchFollowed = jest.spyOn(userApiModule, "getFollowedPeople").mockResolvedValue([]);
    const { AuthContext } = jest.requireActual("../../context/AuthContext") as typeof import("../../context/AuthContext");
    const { FollowedPeopleProvider } = jest.requireActual(
      "../../context/FollowedPeopleContext",
    ) as typeof import("../../context/FollowedPeopleContext");
    const auth = { isAuthenticated: true, isLoading: false, user: { id: 1 } } as unknown as React.ContextType<typeof AuthContext>;
    render(
      <AuthContext.Provider value={auth}>
        <FollowedPeopleProvider>
          <CSVImportAllModal open onClose={jest.fn()} />
        </FollowedPeopleProvider>
      </AuthContext.Provider>,
    );
    await screen.findByText(/Upload a CINE DB backup/, {}, SLOW);
    expect(fetchFollowed).not.toHaveBeenCalled();
    fetchFollowed.mockRestore();
  });
});

// fix-components-sweep-f4: written through the shared CSV writer, not a hand-built join.
describe("list CSV template", () => {
  it("downloads id and title through downloadCSV", () => {
    const download = jest.spyOn(exportUtils, "downloadCSV").mockImplementation(() => undefined);
    try {
      render(<CSVListImportModal open onClose={jest.fn()} lockedListId={7} />);
      fireEvent.click(screen.getByRole("button", { name: /Movie Template/ }));
      expect(download).toHaveBeenCalledWith(
        [{ id: 550, title: "Fight Club" }, { id: 13, title: "Forrest Gump" }],
        "list_movies_template.csv",
      );
    } finally {
      download.mockRestore();
    }
  });
});

describe("personLabel", () => {
  it("falls back to Person <id> for a blank or whitespace name", () => {
    expect(personLabel("", 287)).toBe("Person 287");
    expect(personLabel("   ", 287)).toBe("Person 287");
    expect(personLabel(null, 287)).toBe("Person 287");
    expect(personLabel(" Brad Pitt ", 287)).toBe("Brad Pitt");
  });
});

