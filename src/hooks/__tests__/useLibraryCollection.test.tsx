import React from "react";
import { renderHook, act, waitFor } from "@testing-library/react";
import userApi from "../../api/userApi";
import { useLibraryCollection, type CollectionLoad } from "../useLibraryCollection";
import { AuthContext } from "../../context/AuthContext";

// library-collection-core: the load rules every library collection hook
// shares, pinned once here (the per-hook tests still cover each hook).

let mockGeneration = 1;
jest.mock("../../api/userApi", () => ({
  currentSessionGeneration: () => mockGeneration,
  isCurrentSession: (gen: number) => gen === mockGeneration,
  __esModule: true,
  default: {
    get: jest.fn(),
    interceptors: { request: { use: jest.fn() }, response: { use: jest.fn() } },
  },
}));

const mockGet = userApi.get as jest.Mock;

interface Row { id: number; mediaId: number; mediaType: "movie" | "tv"; title: string }
const EMPTY: string[] = [];
const toTitles = (rows: Row[]): CollectionLoad<string[]> => ({
  state: rows.map((r) => r.title),
  ids: Object.fromEntries(rows.map((r) => [`${r.mediaType}-${r.mediaId}`, r.id])),
});
const row = (n: number): Row => ({ id: 100 + n, mediaId: n, mediaType: "movie", title: `Title ${n}` });

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

const authValue = (isAuthenticated: boolean) => ({
  user: isAuthenticated
    ? { id: 1, username: "u", email: "", first_name: "", last_name: "", is_staff: false, avatar_url: null, email_verified: false }
    : null,
  isLoading: false,
  isAuthenticated,
  login: jest.fn(),
  register: jest.fn(),
  logout: jest.fn(),
  updateProfile: jest.fn(),
  setUserData: jest.fn(),
});

function renderCollection(isAuthenticated = true) {
  let auth = authValue(isAuthenticated);
  const wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(AuthContext.Provider, { value: auth as never }, children);
  const view = renderHook(() => useLibraryCollection({ path: "/things/", toState: toTitles, empty: EMPTY }), { wrapper });
  const signOut = () => { auth = authValue(false); mockGeneration += 1; view.rerender(); };
  return { ...view, signOut };
}

const page = (rows: Row[]) => ({ data: rows });

beforeEach(() => {
  jest.clearAllMocks();
  mockGeneration = 1;
  mockGet.mockResolvedValue(page([]));
});

it("is loading from the first signed-in render, never loaded and empty", () => {
  mockGet.mockReturnValue(new Promise(() => {}));
  const { result } = renderCollection();
  expect(result.current.isLoading).toBe(true);
  expect(result.current.hasLoaded).toBe(false);
});

it("loads only once enabled", async () => {
  mockGet.mockResolvedValue(page([row(1)]));
  const auth = authValue(true);
  const wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(AuthContext.Provider, { value: auth as never }, children);
  const { result, rerender } = renderHook(
    ({ enabled }) => useLibraryCollection({ path: "/things/", toState: toTitles, empty: EMPTY, enabled }),
    { wrapper, initialProps: { enabled: false } },
  );
  expect(mockGet).not.toHaveBeenCalled();
  expect(result.current.hasLoaded).toBe(false);
  rerender({ enabled: true });
  await waitFor(() => expect(result.current.state).toEqual(["Title 1"]));
  expect(mockGet).toHaveBeenCalledTimes(1);
});

it("applies a load: state, server ids and hasLoaded", async () => {
  mockGet.mockResolvedValue(page([row(1), row(2)]));
  const { result } = renderCollection();
  await waitFor(() => expect(result.current.hasLoaded).toBe(true));
  expect(result.current.state).toEqual(["Title 1", "Title 2"]);
  expect(result.current.stateRef.current).toEqual(["Title 1", "Title 2"]);
  expect(result.current.dbIdMap.current).toEqual({ "movie-1": 101, "movie-2": 102 });
  expect(result.current.isLoading).toBe(false);
});

it("updates the ref together with the state, before a re-render", async () => {
  const { result } = renderCollection();
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  act(() => {
    result.current.setState((prev) => [...prev, "A"]);
    expect(result.current.stateRef.current).toEqual(["A"]);
    result.current.setState((prev) => [...prev, "B"]);
  });
  expect(result.current.state).toEqual(["A", "B"]);
});

it("only the newest of overlapping reloads applies", async () => {
  const { result } = renderCollection();
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  const older = deferred<unknown>();
  const newer = deferred<unknown>();
  mockGet.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);
  let first!: Promise<void>;
  let second!: Promise<void>;
  act(() => { first = result.current.reload(); second = result.current.reload(); });
  await act(async () => { newer.resolve(page([row(2)])); await second; });
  await act(async () => { older.resolve(page([row(1)])); await first; });
  expect(result.current.state).toEqual(["Title 2"]);
});

it("reruns a reload that started before a write settled", async () => {
  const { result } = renderCollection();
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  const stale = deferred<unknown>();
  mockGet.mockReturnValueOnce(stale.promise).mockResolvedValueOnce(page([row(1), row(9)]));
  let reloading!: Promise<void>;
  act(() => { reloading = result.current.reload(); });
  await act(async () => { await result.current.inflight.current.run("movie-9", async () => {}, "add"); });
  await act(async () => { stale.resolve(page([row(1)])); await reloading; });
  expect(result.current.state).toEqual(["Title 1", "Title 9"]);
});

it("a failed reload keeps the state and hasLoaded, and records the error", async () => {
  mockGet.mockResolvedValueOnce(page([row(1)]));
  const { result } = renderCollection();
  await waitFor(() => expect(result.current.hasLoaded).toBe(true));
  mockGet.mockRejectedValueOnce(new Error("offline"));
  await act(async () => { await result.current.reload().catch(() => undefined); });
  expect(result.current.state).toEqual(["Title 1"]);
  expect(result.current.hasLoaded).toBe(true);
  expect(result.current.error).toBeInstanceOf(Error);
});

it("a quiet reload that fails keeps the state, sets no error and doesn't throw", async () => {
  mockGet.mockResolvedValueOnce(page([row(1)]));
  const { result } = renderCollection();
  await waitFor(() => expect(result.current.hasLoaded).toBe(true));
  mockGet.mockRejectedValueOnce(new Error("offline"));
  await act(async () => { await result.current.reload({ quiet: true }); });
  expect(result.current.state).toEqual(["Title 1"]);
  expect(result.current.error).toBeNull();
});

it("drops a response that lands after sign-out", async () => {
  const late = deferred<unknown>();
  mockGet.mockReturnValueOnce(late.promise);
  const { result, signOut } = renderCollection();
  signOut();
  await act(async () => { late.resolve(page([row(1)])); await late.promise; });
  expect(result.current.state).toEqual([]);
  expect(result.current.dbIdMap.current).toEqual({});
  expect(result.current.isLoading).toBe(false);
});
