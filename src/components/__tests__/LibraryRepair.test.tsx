import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LibraryRepair } from "../LibraryRepair";
import { pinWatchedZone, refreshPosters } from "../../api/userApi";
import { AbandonedContext } from "../../context/AbandonedContext";
import { lookupImportPosters, type ImportRow } from "../../utils/importPosters";

// library-repair: Edit Profile's "Repair library" section.

const mockShowSuccess = jest.fn();
const mockShowError = jest.fn();
jest.mock("../../hooks/useToast", () => ({
  useToast: () => ({ showSuccess: mockShowSuccess, showError: mockShowError, showInfo: jest.fn() }),
}));
// eslint-disable-next-line no-var -- read from a hoisted jest.mock factory
var mockSignedIn = true;
jest.mock("../../api/userApi", () => {
  class SessionEndedError extends Error {}
  return {
    __esModule: true,
    SessionEndedError,
    SNAPSHOT_BULK_MAX: 50,
    refreshPosters: jest.fn(),
    pinWatchedZone: jest.fn(),
    sessionGuard: () => ({
      isCurrent: () => mockSignedIn,
      check: () => { if (!mockSignedIn) throw new SessionEndedError(); },
    }),
  };
});
jest.mock("../../utils/importPosters", () => ({ __esModule: true, lookupImportPosters: jest.fn() }));
jest.mock("../../utils/formatDate", () => ({
  ...jest.requireActual("../../utils/formatDate"), deviceTimeZone: () => "Asia/Kolkata",
}));

const mockWatchlist = { watchlist: [] as unknown[], hasLoaded: true, reload: jest.fn() };
const mockWatched = { watchedList: [] as unknown[], hasLoaded: true, reload: jest.fn() };
const mockLists = { lists: [] as unknown[], isLoading: false, error: null as unknown, reloadLists: jest.fn() };
const shelf = { abandoned: [] as unknown[], hasLoaded: true, reload: jest.fn() };
jest.mock("../../context/WatchlistContext", () => ({ useWatchlistContext: () => mockWatchlist }));
jest.mock("../../context/WatchedContext", () => ({ useWatchedContext: () => mockWatched }));
jest.mock("../../context/useListsContext", () => ({ useListsContext: () => mockLists }));

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});
jest.setTimeout(20_000);

const lookup = lookupImportPosters as jest.Mock;
const save = refreshPosters as jest.Mock;
const pin = pinWatchedZone as jest.Mock;

const row = (id: number, posterPath: string | null = null, watchedTz = "Europe/London") =>
  ({ id, type: "movie", title: `T${id}`, posterPath, watchedTz });

/** Answers each lookup by id: "found", "none" (TMDB has no poster) or "failed". */
const answerWith = (kind: (id: number) => "found" | "none" | "failed") =>
  lookup.mockImplementation(async (rows: ImportRow[]) => {
    const kinds = rows.map((r) => kind(r.mediaId));
    return {
      found: rows.map((r, i) => ({ posterPath: kinds[i] === "found" ? `/${r.mediaId}.jpg` : null })),
      missing: kinds.filter((k) => k !== "found").length,
      failed: kinds.filter((k) => k === "failed").length,
    };
  });

beforeEach(() => {
  mockSignedIn = true;
  Object.assign(mockWatchlist, { watchlist: [], hasLoaded: true });
  Object.assign(mockWatched, { watchedList: [], hasLoaded: true });
  Object.assign(mockLists, { lists: [], isLoading: false, error: null });
  Object.assign(shelf, { abandoned: [], hasLoaded: true });
  for (const reload of [mockWatchlist.reload, mockWatched.reload, mockLists.reloadLists, shelf.reload]) {
    reload.mockResolvedValue(undefined);
  }
  save.mockResolvedValue({ data: { updated: 1 } });
});

function renderRepair(onBusyChange = jest.fn()) {
  render(
    <AbandonedContext.Provider value={shelf as never}>
      <LibraryRepair header={<h3>Repair library</h3>} disabled={false} onBusyChange={onBusyChange} />
    </AbandonedContext.Provider>,
  );
}

const startPosters = () => fireEvent.click(screen.getByRole("button", { name: /Look up missing posters/ }));

describe("what is offered", () => {
  it("shows nothing when every title has a poster and every watch a zone", () => {
    mockWatched.watchedList = [row(1, "/a.jpg")];
    renderRepair();
    expect(screen.queryByText("Repair library")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("lists both problems with their counts", () => {
    mockWatched.watchedList = [row(1), row(2, "/b.jpg", ""), row(3, null, "")];
    renderRepair();
    expect(screen.getByText("Repair library")).toBeInTheDocument();
    expect(screen.getByText("2 titles have no poster.")).toBeInTheDocument();
    expect(screen.getByText(/^2 watches have no time zone/)).toBeInTheDocument();
  });

  it("counts a title once across collections", () => {
    mockWatchlist.watchlist = [row(1)];
    mockLists.lists = [{ items: [row(1)] }, { items: [row(1)] }];
    shelf.abandoned = [row(1)];
    renderRepair();
    expect(screen.getByText("1 title has no poster.")).toBeInTheDocument();
    expect(screen.queryByText(/no time zone/)).not.toBeInTheDocument();
  });

  it("offers nothing from a collection that hasn't loaded", () => {
    Object.assign(mockWatchlist, { watchlist: [row(1)], hasLoaded: false });
    Object.assign(mockWatched, { watchedList: [row(2, null, "")], hasLoaded: false });
    Object.assign(mockLists, { lists: [{ items: [row(3)] }], error: new Error("down") });
    Object.assign(shelf, { abandoned: [row(4)], hasLoaded: false });
    renderRepair();
    expect(screen.queryByText("Repair library")).not.toBeInTheDocument();
  });
});

describe("posters", () => {
  it("saves what it found, posters only, and reports the rest", async () => {
    mockWatched.watchedList = [row(1), row(2), row(3), row(4)];
    answerWith((id) => (id <= 2 ? "found" : id === 3 ? "none" : "failed"));
    const onBusyChange = jest.fn();
    renderRepair(onBusyChange);
    startPosters();
    expect(onBusyChange).toHaveBeenLastCalledWith(true);
    expect(await screen.findByText(
      "Found posters for 2 titles. 1 title has no poster on TMDB. 1 title couldn't be looked up. Try again later.",
    )).toBeInTheDocument();
    expect(save.mock.calls).toEqual([[[
      { mediaId: 1, mediaType: "movie", posterPath: "/1.jpg" },
      { mediaId: 2, mediaType: "movie", posterPath: "/2.jpg" },
    ]]]);
    expect(mockWatched.reload).toHaveBeenCalledTimes(1);
    expect(onBusyChange).toHaveBeenLastCalledWith(false);
    expect(mockShowSuccess).not.toHaveBeenCalled();
  });

  it("says so in a toast when every poster was found", async () => {
    mockWatched.watchedList = [row(1)];
    answerWith(() => "found");
    renderRepair();
    startPosters();
    await waitFor(() => expect(mockShowSuccess).toHaveBeenCalledWith("Found posters for 1 title."));
  });

  it("saves each part of 50 before looking up the next", async () => {
    mockWatched.watchedList = Array.from({ length: 60 }, (_, i) => row(i + 1));
    answerWith(() => "found");
    save.mockResolvedValueOnce({ data: { updated: 50 } }).mockRejectedValueOnce(new Error("down"));
    renderRepair();
    startPosters();
    expect(await screen.findByText("Found posters for 50 titles.")).toBeInTheDocument();
    expect(lookup.mock.calls.map((c) => c[0].length)).toEqual([50, 10]);
    expect(mockShowError).toHaveBeenCalledWith("Couldn't save the posters. Please try again.");
    expect(mockWatched.reload).toHaveBeenCalledTimes(1);
  });

  it("stops after a part TMDB never answered, and counts the titles left", async () => {
    mockWatched.watchedList = Array.from({ length: 160 }, (_, i) => row(i + 1));
    answerWith((id) => (id <= 50 ? "found" : "failed"));
    renderRepair();
    startPosters();
    expect(await screen.findByText(
      "Found posters for 50 titles. 110 titles couldn't be looked up. Try again later.",
    )).toBeInTheDocument();
    expect(lookup).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("goes on after a part where only some lookups failed", async () => {
    mockWatched.watchedList = Array.from({ length: 60 }, (_, i) => row(i + 1));
    answerWith((id) => (id < 50 ? "failed" : "found"));
    renderRepair();
    startPosters();
    expect(await screen.findByText(/^Found posters for 11 titles\. 49 titles couldn't/)).toBeInTheDocument();
    expect(lookup).toHaveBeenCalledTimes(2);
  });

  it("writes and says nothing once the session has ended", async () => {
    mockWatched.watchedList = [row(1)];
    let finish!: () => void;
    lookup.mockImplementation(() => new Promise((resolve) => {
      finish = () => resolve({ found: [{ posterPath: "/1.jpg" }], missing: 0, failed: 0 });
    }));
    renderRepair();
    startPosters();
    mockSignedIn = false;
    await act(async () => finish());
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(save).not.toHaveBeenCalled();
    expect(mockWatched.reload).not.toHaveBeenCalled();
    expect(mockShowSuccess).not.toHaveBeenCalled();
    expect(mockShowError).not.toHaveBeenCalled();
  });
});

describe("time zone", () => {
  async function confirmPin() {
    fireEvent.click(screen.getByRole("button", { name: /Set time zone to Asia\/Kolkata/ }));
    expect(await screen.findByText("Set the time zone to Asia/Kolkata?")).toBeInTheDocument();
    expect(screen.getByText(/can't be undone/)).toBeInTheDocument();
    expect(pin).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Set time zone" }));
  }

  it("asks with the zone named, then stores it and reloads", async () => {
    mockWatched.watchedList = [row(1, "/a.jpg", "")];
    pin.mockResolvedValue({ data: { updated: 1 } });
    renderRepair();
    await confirmPin();
    await waitFor(() => expect(mockShowSuccess).toHaveBeenCalledWith("Set the time zone on 1 watch."));
    expect(mockWatched.reload).toHaveBeenCalledTimes(1);
  });

  it("shows an error and changes nothing when it is refused", async () => {
    mockWatched.watchedList = [row(1, "/a.jpg", "")];
    pin.mockRejectedValue(new Error("down"));
    renderRepair();
    await confirmPin();
    await waitFor(() => expect(mockShowError).toHaveBeenCalledWith("Couldn't set the time zone. Please try again."));
    expect(mockWatched.reload).not.toHaveBeenCalled();
  });
});
