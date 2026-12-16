import React from "react";
import { renderHook, act, waitFor } from "@testing-library/react";
import userApi from "../../api/userApi";
import { useWatched } from "../useWatched";
import { AuthContext } from "../../context/AuthContext";
import type { WatchedInput } from "../../types";

jest.mock("../../api/userApi", () => ({
  // One session throughout: the stale-session guard is covered in sessionGeneration.test.tsx.
  currentSessionGeneration: () => 0,
  isCurrentSession: () => true,
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
    delete: jest.fn(),
    patch: jest.fn(),
    interceptors: { request: { use: jest.fn() }, response: { use: jest.fn() } },
  },
}));

const mockGet = userApi.get as jest.Mock;
const mockPost = userApi.post as jest.Mock;
const mockDelete = userApi.delete as jest.Mock;
const mockPatch = userApi.patch as jest.Mock;

const mockAuthValue = {
  user: { id: 1, username: "testuser", email: "t@t.com", first_name: "", last_name: "", is_staff: false, avatar_url: null, email_verified: false },
  isLoading: false,
  isAuthenticated: true,
  login: jest.fn(),
  register: jest.fn(),
  logout: jest.fn(),
  updateProfile: jest.fn(),
  setUserData: jest.fn(),
};

const wrapper = ({ children }: { children: React.ReactNode }) =>
  React.createElement(AuthContext.Provider, { value: mockAuthValue }, children);


const makeEntry = (overrides: Partial<WatchedInput> = {}): WatchedInput => ({
  id: 1,
  type: "movie",
  title: "Test Movie",
  posterPath: "/poster.jpg",
  voteAverage: 7.5,
  ...overrides,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockGet.mockResolvedValue({ data: [] });
  mockPost.mockResolvedValue({ data: { id: 99, watchedAt: "2024-01-01T00:00:00Z" } });
  mockDelete.mockResolvedValue({});
  mockPatch.mockResolvedValue({});
});

describe("useWatched", () => {
  it("reports loading on the first render", () => {
    mockGet.mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => useWatched(), { wrapper });
    expect(result.current.isLoading).toBe(true);
  });

  it("records an error when the initial load fails", async () => {
    mockGet.mockRejectedValueOnce(new Error("network"));
    const { result } = renderHook(() => useWatched(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.error).toBeInstanceOf(Error);
    expect(result.current.watchedList).toHaveLength(0);
  });

  it("double toggle on the same item sends one POST", async () => {
    const { result } = renderHook(() => useWatched(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    const entry = makeEntry({ id: 3 });
    await act(async () => {
      await Promise.all([result.current.toggle(entry), result.current.toggle(entry)]);
    });

    expect(mockPost).toHaveBeenCalledTimes(1);
    expect(mockDelete).not.toHaveBeenCalled();
    expect(result.current.isWatched(3, "movie")).toBe(true);
  });

  it("remove while the add is in flight runs after it and ends unwatched", async () => {
    const { result } = renderHook(() => useWatched(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      await Promise.all([result.current.add(makeEntry({ id: 4 })), result.current.remove(4, "movie")]);
    });

    expect(mockPost).toHaveBeenCalledTimes(1);
    expect(mockDelete).toHaveBeenCalledWith("/watched/99/");
    expect(mockPost.mock.invocationCallOrder[0]).toBeLessThan(mockDelete.mock.invocationCallOrder[0]!);
    expect(result.current.isWatched(4, "movie")).toBe(false);
  });

  it("a reload that started before an add and lands after it keeps the item", async () => {
    const { result } = renderHook(() => useWatched(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let answerStale!: (v: unknown) => void;
    mockGet
      .mockReturnValueOnce(new Promise((res) => { answerStale = res; })) // the stale reload
      .mockResolvedValueOnce({ data: [{ id: 99, mediaId: 5, mediaType: "movie", title: "T", posterPath: null,
        voteAverage: 7, watchedAt: "2024-01-01T00:00:00Z", watchedTz: "" }] }); // its rerun
    let reloading!: Promise<void>;
    act(() => { reloading = result.current.reload(); });
    await act(async () => { await result.current.add(makeEntry({ id: 5 })); });
    await act(async () => { answerStale({ data: [] }); await reloading; });

    expect(mockGet).toHaveBeenCalledTimes(3); // mount, stale (dropped), rerun
    expect(result.current.isWatched(5, "movie")).toBe(true);
    await act(async () => { await result.current.remove(5, "movie"); });
    expect(mockDelete).toHaveBeenCalledWith("/watched/99/");
  });

  it("Clear All during a pending add is sent after it and ends empty", async () => {
    const { result } = renderHook(() => useWatched(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let answerAdd!: (v: unknown) => void;
    mockPost.mockReturnValueOnce(new Promise((res) => { answerAdd = res; }));
    let adding!: Promise<void>;
    let clearing!: Promise<void>;
    act(() => {
      adding = result.current.add(makeEntry({ id: 6 }));
      clearing = result.current.clearAll();
    });
    expect(mockDelete).not.toHaveBeenCalled();
    await act(async () => {
      answerAdd({ data: { id: 100, watchedAt: "2024-01-01T00:00:00Z" } });
      await Promise.all([adding, clearing]);
    });
    expect(mockDelete).toHaveBeenCalledWith("/watched/clear/");
    expect(result.current.watchedList).toEqual([]);
  });

  it("an add during a clear is sent after the clear", async () => {
    const { result } = renderHook(() => useWatched(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let answerClear!: (v: unknown) => void;
    mockDelete.mockReturnValueOnce(new Promise((res) => { answerClear = res; }));
    let clearing!: Promise<void>;
    let adding!: Promise<void>;
    act(() => {
      clearing = result.current.clearAll();
      adding = result.current.add(makeEntry({ id: 7 }));
    });
    expect(mockPost).not.toHaveBeenCalled();
    await act(async () => { answerClear({}); await Promise.all([clearing, adding]); });
    expect(mockPost).toHaveBeenCalledTimes(1);
    expect(result.current.isWatched(7, "movie")).toBe(true);
  });

  it("add() sends and keeps a placeholder title when TMDB gives none (the server refuses blank)", async () => {
    const { result } = renderHook(() => useWatched(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(async () => { await result.current.add({ id: 550, type: "movie", title: "", posterPath: null, voteAverage: 7 }); });
    expect(mockPost).toHaveBeenCalledWith("/watched/", expect.objectContaining({ title: "Untitled (#550)" }));
    expect(result.current.watchedList.find((w) => w.id === 550)?.title).toBe("Untitled (#550)");
  });

  it("toggle after the first write settles runs normally", async () => {
    const { result } = renderHook(() => useWatched(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    const entry = makeEntry({ id: 6 });
    await act(async () => { await result.current.toggle(entry); });
    await act(async () => { await result.current.toggle(entry); });

    expect(mockPost).toHaveBeenCalledTimes(1);
    expect(mockDelete).toHaveBeenCalledTimes(1);
    expect(result.current.isWatched(6, "movie")).toBe(false);
  });

  it("puts a newly watched title first (newest-first, like the API)", async () => {
    const { result } = renderHook(() => useWatched(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => { await result.current.add(makeEntry({ id: 7, title: "Older" })); });
    await act(async () => { await result.current.add(makeEntry({ id: 8, title: "Newer" })); });

    expect(result.current.watchedList.map((i) => i.id)).toEqual([8, 7]);
  });
});

// load-states: a page can tell "never loaded" apart from "the last reload failed".
describe("useWatched hasLoaded", () => {
  it("is false until the first load succeeds, and false after a failed first load", async () => {
    mockGet.mockRejectedValueOnce(new Error("network"));
    const { result } = renderHook(() => useWatched(), { wrapper });
    expect(result.current.hasLoaded).toBe(false);
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.hasLoaded).toBe(false);
  });

  it("stays true, with the list kept, when a later reload fails", async () => {
    mockGet.mockResolvedValueOnce({ data: [{ id: 5, mediaId: 1, mediaType: "movie", title: "Kept", posterPath: null, voteAverage: 7, watchedAt: "2024-01-01T00:00:00Z", watchedTz: "", runtimeMinutes: null, platform: null }] });
    const { result } = renderHook(() => useWatched(), { wrapper });
    await waitFor(() => expect(result.current.hasLoaded).toBe(true));

    mockGet.mockRejectedValueOnce(new Error("network"));
    await act(async () => { await result.current.reload().catch(() => {}); });
    expect(result.current.error).toBeInstanceOf(Error);
    expect(result.current.hasLoaded).toBe(true);
    expect(result.current.watchedList.map((w) => w.title)).toEqual(["Kept"]);
  });

  it("is false once signed out", async () => {
    let authed = true;
    const authWrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(AuthContext.Provider, { value: { ...mockAuthValue, isAuthenticated: authed } }, children);
    const { result, rerender } = renderHook(() => useWatched(), { wrapper: authWrapper });
    await waitFor(() => expect(result.current.hasLoaded).toBe(true));
    authed = false;
    rerender();
    expect(result.current.hasLoaded).toBe(false);
  });
});

describe("overlapping reloads (fix-hooks-sweep-f2)", () => {
  const row = (mediaId: number, title: string) => ({
    id: 100 + mediaId, mediaId, mediaType: "movie", title, posterPath: null, voteAverage: 7,
    watchedAt: "2024-01-01T00:00:00Z", watchedTz: "", runtimeMinutes: null, platform: null,
  });

  it("keeps the newer reload's list when the older one resolves last", async () => {
    let answerFirst!: (v: unknown) => void;
    mockGet.mockReturnValueOnce(new Promise((res) => { answerFirst = res; }));
    const { result } = renderHook(() => useWatched(), { wrapper });
    await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(1));

    let answerSecond!: (v: unknown) => void;
    mockGet.mockReturnValueOnce(new Promise((res) => { answerSecond = res; }));
    let second!: Promise<void>;
    act(() => { second = result.current.reload(); });
    await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(2));

    // The older one finishing first doesn't end loading or apply anything.
    await act(async () => { answerFirst({ data: [row(1, "Old")] }); });
    expect(result.current.isLoading).toBe(true);
    expect(result.current.watchedList).toEqual([]);

    await act(async () => { answerSecond({ data: [row(1, "Old"), row(2, "Imported")] }); await second; });
    expect(result.current.isLoading).toBe(false);
    expect(result.current.watchedList.map((w) => w.title)).toEqual(["Old", "Imported"]);
  });

  it("an older reload resolving after the newer one doesn't overwrite it", async () => {
    let answerFirst!: (v: unknown) => void;
    mockGet.mockReturnValueOnce(new Promise((res) => { answerFirst = res; }));
    const { result } = renderHook(() => useWatched(), { wrapper });
    await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(1));

    mockGet.mockResolvedValueOnce({ data: [row(2, "Imported")] });
    await act(async () => { await result.current.reload(); });
    expect(result.current.isLoading).toBe(false);

    await act(async () => { answerFirst({ data: [] }); });
    expect(result.current.watchedList.map((w) => w.title)).toEqual(["Imported"]);
    expect(result.current.isLoading).toBe(false);
  });
});

// rating-queue: the load keeps the metadata fields the DTO carries.
describe("useWatched load mapping", () => {
  it("keeps release year and original language", async () => {
    mockGet.mockResolvedValueOnce({ data: [{ id: 5, mediaId: 1, mediaType: "movie", title: "Dune", posterPath: null, voteAverage: 7, watchedAt: "2024-01-01T00:00:00Z", watchedTz: "", runtimeMinutes: null, platform: null, originalLanguage: "en", releaseYear: 2021 }] });
    const { result } = renderHook(() => useWatched(), { wrapper });
    await waitFor(() => expect(result.current.hasLoaded).toBe(true));
    expect(result.current.watchedList[0]).toMatchObject({ releaseYear: 2021, originalLanguage: "en" });
  });
});

// cross-tab-library-sync: a quiet reload keeps the list on screen (no loading
// state) and a failed one keeps the list with no error.
describe("quiet reload", () => {
  beforeEach(() => mockGet.mockReset());

  const row = (n: number) => ({
    id: n, mediaId: n, mediaType: "movie", title: `T${n}`, posterPath: null, voteAverage: 7,
    watchedAt: "2026-12-01T20:00:00Z", watchedTz: "", runtimeMinutes: null, platform: null,
    originalLanguage: null, releaseYear: null,
  });
  const page = (rows: unknown[]) => ({ data: { count: rows.length, next: null, previous: null, results: rows } });

  test("a quiet reload never shows loading and applies the new list", async () => {
    mockGet.mockResolvedValueOnce(page([row(1)]));
    const { result } = renderHook(() => useWatched(), { wrapper });
    await waitFor(() => expect(result.current.watchedList).toHaveLength(1));

    let release!: (v: unknown) => void;
    mockGet.mockReturnValueOnce(new Promise((r) => { release = r; }));
    let pending!: Promise<void>;
    act(() => { pending = result.current.reload({ quiet: true }); });
    expect(result.current.isLoading).toBe(false);
    expect(result.current.watchedList).toHaveLength(1);
    await act(async () => { release(page([row(1), row(2)])); await pending; });
    expect(result.current.watchedList).toHaveLength(2);
  });

  test("a failed quiet reload keeps the list and records no error", async () => {
    mockGet.mockResolvedValueOnce(page([row(1)]));
    const { result } = renderHook(() => useWatched(), { wrapper });
    await waitFor(() => expect(result.current.watchedList).toHaveLength(1));

    mockGet.mockRejectedValueOnce(new Error("offline"));
    await act(async () => { await result.current.reload({ quiet: true }); });
    expect(result.current.watchedList).toHaveLength(1);
    expect(result.current.error).toBeNull();
    expect(result.current.isLoading).toBe(false);
  });

  test("a normal reload still reports its failure", async () => {
    mockGet.mockResolvedValueOnce(page([row(1)]));
    const { result } = renderHook(() => useWatched(), { wrapper });
    await waitFor(() => expect(result.current.watchedList).toHaveLength(1));

    mockGet.mockRejectedValueOnce(new Error("offline"));
    await act(async () => { await result.current.reload().catch(() => undefined); });
    expect(result.current.error).not.toBeNull();
  });
});

// watch-date-picker: a past watch time is sent and placed by its date.
describe("useWatched with a picked watch date", () => {
  it("sends watchedAt and places the entry among older watches", async () => {
    mockGet.mockResolvedValueOnce({ data: [
      { id: 1, mediaId: 10, mediaType: "movie", title: "Newest", posterPath: null, voteAverage: 0, watchedAt: "2026-12-01T12:00:00Z", watchedTz: "" },
      { id: 2, mediaId: 11, mediaType: "movie", title: "Oldest", posterPath: null, voteAverage: 0, watchedAt: "2024-01-01T12:00:00Z", watchedTz: "" },
    ] });
    mockPost.mockResolvedValueOnce({ data: { id: 3, watchedAt: "2025-06-15T06:30:00Z", watchedTz: "Asia/Kolkata" } });
    const { result } = renderHook(() => useWatched(), { wrapper });
    await waitFor(() => expect(result.current.watchedList).toHaveLength(2));

    await act(async () => {
      await result.current.add(makeEntry({ id: 12, title: "Picked", watchedAt: "2025-06-15T06:30:00.000Z" }));
    });

    expect(mockPost).toHaveBeenCalledWith("/watched/", expect.objectContaining({ watchedAt: "2025-06-15T06:30:00.000Z" }));
    expect(result.current.watchedList.map((i) => i.id)).toEqual([10, 12, 11]);
    expect(result.current.watchedList[1]!.watchedTz).toBe("Asia/Kolkata");
  });

  it("sends no watchedAt for a watch logged now", async () => {
    const { result } = renderHook(() => useWatched(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(async () => { await result.current.add(makeEntry({ id: 20 })); });
    expect(mockPost.mock.calls[0][1]).not.toHaveProperty("watchedAt");
  });
});

describe("restore (undo-removals)", () => {
  const row = (id: number, mediaId: number, watchedAt: string) => ({
    id, mediaId, mediaType: "movie", title: `T${mediaId}`, posterPath: null, voteAverage: 7,
    watchedAt, watchedTz: "Asia/Kolkata", runtimeMinutes: 139, platform: "Netflix",
  });
  const counts = (over = {}) => ({ data: { added: 1, skipped: 0, ignored: 0, overLimit: 0, ...over } });

  async function removed() {
    mockGet.mockResolvedValue({ data: [
      row(1, 10, "2026-12-01T12:00:00Z"), row(2, 11, "2025-03-14T12:00:00Z"), row(3, 12, "2024-01-01T12:00:00Z"),
    ] });
    const { result } = renderHook(() => useWatched(), { wrapper });
    await waitFor(() => expect(result.current.watchedList).toHaveLength(3));
    const before = result.current.watchedList;
    let entry!: NonNullable<Awaited<ReturnType<typeof result.current.remove>>>;
    await act(async () => { entry = (await result.current.remove(11, "movie"))!; });
    return { result, before, entry };
  }

  it("puts the entry back at its place with everything it had, removable again", async () => {
    const { result, before, entry } = await removed();
    mockPost.mockResolvedValueOnce(counts({ id: 77 }));
    await act(async () => { await result.current.restore(entry); });

    expect(mockPost).toHaveBeenCalledWith("/watched/bulk/", { entries: [expect.objectContaining({
      mediaId: 11, mediaType: "movie", watchedAt: "2025-03-14T12:00:00Z", watchedTz: "Asia/Kolkata",
      runtimeMinutes: 139, platform: "Netflix",
    })] });
    expect(result.current.watchedList).toEqual(before);
    await act(async () => { await result.current.remove(11, "movie"); });
    expect(mockDelete).toHaveBeenLastCalledWith("/watched/77/");
  });

  it("leaves an entry added again meanwhile alone", async () => {
    const { result, entry } = await removed();
    mockPost.mockResolvedValueOnce({ data: { id: 80, watchedAt: "2026-12-15T12:00:00Z", watchedTz: "" } });
    await act(async () => {
      // Queued behind the new watch in the title's slot.
      await Promise.all([result.current.add(makeEntry({ id: 11 })), result.current.restore(entry)]);
    });
    expect(mockPost).toHaveBeenCalledTimes(1);
    expect(result.current.watchedList.find((w) => w.id === 11)?.watchedAt).toBe("2026-12-15T12:00:00Z");
  });

  it("reloads when the server already had it", async () => {
    const { result, entry } = await removed();
    mockPost.mockResolvedValueOnce(counts({ added: 0, skipped: 1 }));
    const loads = mockGet.mock.calls.length;
    await act(async () => { await result.current.restore(entry); });
    await waitFor(() => expect(result.current.isWatched(11, "movie")).toBe(true));
    expect(mockGet.mock.calls.length).toBeGreaterThan(loads);
  });

  it("is an error when the collection is full", async () => {
    const { result, entry } = await removed();
    mockPost.mockResolvedValueOnce(counts({ added: 0, overLimit: 1 }));
    await act(async () => { await expect(result.current.restore(entry)).rejects.toThrow("limit"); });
    expect(result.current.isWatched(11, "movie")).toBe(false);
  });

  it("resolves with nothing when there was nothing to remove", async () => {
    const { result } = renderHook(() => useWatched(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await expect(result.current.remove(99, "movie")).resolves.toBeUndefined();
    expect(mockDelete).not.toHaveBeenCalled();
  });
});
