import React from "react";
import { renderHook, act, waitFor } from "@testing-library/react";
import userApi from "../../api/userApi";
import { useWatchlist } from "../useWatchlist";
import { useWatched } from "../useWatched";
import { useLists } from "../useLists";
import { AuthContext } from "../../context/AuthContext";

// library-bulk-actions: removeMany is ordered like a clear, applies each
// settled chunk, and keeps a failed chunk's titles.

let mockGeneration = 1;
jest.mock("../../api/userApi", () => {
  // The real chunking, over the mocked client.
  const bulkRemove = async (
    kind: string | { listId: number },
    items: unknown[],
    onChunk: (c: { items: unknown[]; removed: number | null }) => void,
    { guard }: { guard?: { check(): void } } = {},
  ) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const client = require("../../api/userApi").default;
    const url = typeof kind === "string" ? `/${kind}/bulk-remove/` : `/lists/${kind.listId}/items/bulk-remove/`;
    for (let i = 0; i < items.length; i += 500) {
      guard?.check();
      const chunk = items.slice(i, i + 500);
      try {
        const { data } = await client.post(url, { items: chunk });
        onChunk({ items: chunk, removed: data.removed });
      } catch {
        onChunk({ items: chunk, removed: null });
      }
    }
  };
  return {
    currentSessionGeneration: () => mockGeneration,
    isCurrentSession: (gen: number) => gen === mockGeneration,
    sessionGuard: () => {
      const gen = mockGeneration;
      return {
        isCurrent: () => gen === mockGeneration,
        check: () => { if (gen !== mockGeneration) throw new Error("session ended"); },
      };
    },
    bulkRemove,
    __esModule: true,
    default: {
      get: jest.fn(),
      post: jest.fn(),
      delete: jest.fn(),
      patch: jest.fn(),
      interceptors: { request: { use: jest.fn() }, response: { use: jest.fn() } },
    },
  };
});

const mockGet = userApi.get as jest.Mock;
const mockPost = userApi.post as jest.Mock;

const authValue = {
  user: { id: 1, username: "u", email: "", first_name: "", last_name: "", is_staff: false, avatar_url: null, email_verified: false },
  isLoading: false,
  isAuthenticated: true,
  login: jest.fn(), register: jest.fn(), logout: jest.fn(), updateProfile: jest.fn(), setUserData: jest.fn(),
} as unknown as React.ContextType<typeof AuthContext>;
const wrapper = ({ children }: { children: React.ReactNode }) =>
  React.createElement(AuthContext.Provider, { value: authValue }, children);

function deferred<T = unknown>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((res) => { resolve = res; });
  return { promise, resolve };
}

const row = (n: number) => ({
  id: 100 + n, mediaId: n, mediaType: "movie", title: `T${n}`, posterPath: null, voteAverage: 7,
  addedAt: "2024-01-01T00:00:00Z", watchedAt: "2024-01-01T00:00:00Z",
});

beforeEach(() => {
  jest.clearAllMocks();
  mockGeneration = 1;
});

it("a watchlist add during a bulk remove runs after it and the title ends on the watchlist", async () => {
  mockGet.mockResolvedValue({ data: [row(1), row(2)] });
  const { result } = renderHook(() => useWatchlist(), { wrapper });
  await waitFor(() => expect(result.current.watchlist).toHaveLength(2));

  const removal = deferred<{ data: { removed: number } }>();
  const calls: string[] = [];
  mockPost.mockImplementation((url: string) => {
    calls.push(url);
    if (url === "/watchlist/bulk-remove/") return removal.promise;
    return Promise.resolve({ data: { id: 300, addedAt: "2024-02-01T00:00:00Z" } });
  });

  let removing!: Promise<unknown>;
  let adding!: Promise<unknown>;
  act(() => {
    removing = result.current.removeMany([{ id: 1, type: "movie" }, { id: 2, type: "movie" }]);
    adding = result.current.add({ id: 1, type: "movie", title: "T1", posterPath: null, voteAverage: 7 });
  });
  await act(async () => { await Promise.resolve(); });
  expect(calls).toEqual(["/watchlist/bulk-remove/"]);

  await act(async () => { removal.resolve({ data: { removed: 2 } }); await Promise.all([removing, adding]); });
  expect(calls).toEqual(["/watchlist/bulk-remove/", "/watchlist/"]);
  expect(result.current.watchlist.map((i) => i.id)).toEqual([1]);
});

it("keeps a failed chunk's titles and reports them", async () => {
  mockGet.mockResolvedValue({ data: Array.from({ length: 600 }, (_, i) => row(i + 1)) });
  const { result } = renderHook(() => useWatched(), { wrapper });
  await waitFor(() => expect(result.current.watchedList).toHaveLength(600));
  mockPost
    .mockResolvedValueOnce({ data: { removed: 500 } })
    .mockRejectedValueOnce(new Error("down"));

  let outcome: unknown;
  await act(async () => {
    outcome = await result.current.removeMany(result.current.watchedList.map((i) => ({ id: i.id, type: i.type })));
  });
  expect(outcome).toEqual({ removed: 500, failed: 100 });
  expect(mockPost).toHaveBeenCalledTimes(2);
  expect(result.current.watchedList).toHaveLength(100);
});

it("removes from one list only", async () => {
  const list = (id: number) => ({
    id, name: `L${id}`, description: "", createdAt: "2024-01-01T00:00:00Z", items: [row(1), row(2)],
  });
  mockGet.mockResolvedValue({ data: [list(7), list(8)] });
  const { result } = renderHook(() => useLists(), { wrapper });
  await waitFor(() => expect(result.current.lists).toHaveLength(2));
  mockPost.mockResolvedValue({ data: { removed: 1 } });

  await act(async () => { await result.current.removeManyFromList(7, [{ id: 1, type: "movie" }]); });
  expect(mockPost).toHaveBeenCalledWith("/lists/7/items/bulk-remove/", { items: [{ mediaId: 1, mediaType: "movie" }] });
  expect(result.current.lists.find((l) => l.id === 7)!.items.map((i) => i.id)).toEqual([2]);
  expect(result.current.lists.find((l) => l.id === 8)!.items).toHaveLength(2);
});

it("a second bulk remove of other titles runs on its own instead of joining the first", async () => {
  mockGet.mockResolvedValue({ data: [row(1), row(2), row(3)] });
  const { result } = renderHook(() => useWatched(), { wrapper });
  await waitFor(() => expect(result.current.watchedList).toHaveLength(3));

  const first = deferred<{ data: { removed: number } }>();
  mockPost.mockReturnValueOnce(first.promise).mockResolvedValueOnce({ data: { removed: 1 } });

  let a!: Promise<unknown>;
  let b!: Promise<unknown>;
  let repeat!: Promise<unknown>;
  act(() => {
    a = result.current.removeMany([{ id: 1, type: "movie" }, { id: 2, type: "movie" }]);
    repeat = result.current.removeMany([{ id: 2, type: "movie" }, { id: 1, type: "movie" }]);
    b = result.current.removeMany([{ id: 3, type: "movie" }]);
  });
  expect(repeat).toBe(a); // the same selection again joins

  let outcomes: unknown[] = [];
  await act(async () => { first.resolve({ data: { removed: 2 } }); outcomes = await Promise.all([a, b]); });
  expect(outcomes).toEqual([{ removed: 2, failed: 0 }, { removed: 1, failed: 0 }]);
  expect(mockPost.mock.calls.map(([, body]) => body.items.map((i: { mediaId: number }) => i.mediaId)))
    .toEqual([[1, 2], [3]]);
  expect(result.current.watchedList).toHaveLength(0);
});
