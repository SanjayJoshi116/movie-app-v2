import type { ReactNode } from "react";
import { renderHook, act, waitFor } from "@testing-library/react";
import userApi from "../../api/userApi";
import { useAbandoned } from "../useAbandoned";
import { AuthContext } from "../../context/AuthContext";
import { WatchedContext } from "../../context/WatchedContext";

// did-not-finish: the shelf hook, and its rule that a watched title isn't shown on it.

jest.mock("../../api/userApi", () => ({
  currentSessionGeneration: () => 0,
  isCurrentSession: () => true,
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
    delete: jest.fn(),
    interceptors: { request: { use: jest.fn() }, response: { use: jest.fn() } },
  },
}));

const mockGet = userApi.get as jest.Mock;
const mockPost = userApi.post as jest.Mock;
const mockDelete = userApi.delete as jest.Mock;

const auth = {
  user: { id: 1, username: "u", email: "", first_name: "", last_name: "", is_staff: false, avatar_url: null, email_verified: false },
  isLoading: false, isAuthenticated: true,
  login: jest.fn(), register: jest.fn(), logout: jest.fn(), updateProfile: jest.fn(), setUserData: jest.fn(),
};

const row = (id: number, mediaId: number) => ({
  id, mediaId, mediaType: "movie", title: `T${mediaId}`, posterPath: null, voteAverage: 7, abandonedAt: "2024-01-01T00:00:00Z",
});

function wrapperWith(watchedIds: number[]) {
  const watched = { watchedList: watchedIds.map((id) => ({ id, type: "movie" })) } as never;
  return ({ children }: { children: ReactNode }) => (
    <AuthContext.Provider value={auth as never}>
      <WatchedContext.Provider value={watched}>{children}</WatchedContext.Provider>
    </AuthContext.Provider>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGet.mockResolvedValue({ data: [row(1, 10), row(2, 20)] });
  mockPost.mockResolvedValue({ data: { id: 3, abandonedAt: "2024-02-01T00:00:00Z" } });
  mockDelete.mockResolvedValue({});
});

it("loads the shelf, leaving out titles the watched history holds", async () => {
  const { result } = renderHook(() => useAbandoned(), { wrapper: wrapperWith([20]) });
  await waitFor(() => expect(result.current.hasLoaded).toBe(true));
  expect(result.current.abandoned.map((a) => a.id)).toEqual([10]);
});

it("sends and keeps a placeholder title when TMDB gives none (the server refuses blank)", async () => {
  const { result } = renderHook(() => useAbandoned(), { wrapper: wrapperWith([]) });
  await waitFor(() => expect(result.current.hasLoaded).toBe(true));
  await act(async () => { await result.current.add({ id: 550, type: "movie", title: "", posterPath: null, voteAverage: 7 }); });
  expect(mockPost).toHaveBeenCalledWith("/abandoned/", expect.objectContaining({ title: "Untitled (#550)" }));
  expect(result.current.abandoned.find((a) => a.id === 550)?.title).toBe("Untitled (#550)");
});

it("adds and removes through explicit writes", async () => {
  const { result } = renderHook(() => useAbandoned(), { wrapper: wrapperWith([]) });
  await waitFor(() => expect(result.current.hasLoaded).toBe(true));

  await act(async () => { await result.current.add({ id: 30, type: "movie", title: "New", posterPath: null, voteAverage: 6 }); });
  expect(mockPost).toHaveBeenCalledWith("/abandoned/", expect.objectContaining({ mediaId: 30, mediaType: "movie" }));
  expect(result.current.abandoned[0]).toMatchObject({ id: 30, abandonedAt: "2024-02-01T00:00:00Z" });

  await act(async () => { await result.current.remove(10, "movie"); });
  expect(mockDelete).toHaveBeenCalledWith("/abandoned/1/");
  expect(result.current.abandoned.map((a) => a.id)).toEqual([30, 20]);
});

it("keeps the list and reports a failed load", async () => {
  mockGet.mockRejectedValueOnce(new Error("down"));
  const { result } = renderHook(() => useAbandoned(), { wrapper: wrapperWith([]) });
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  expect(result.current.error).toBeTruthy();
  expect(result.current.hasLoaded).toBe(false);
});

it("drops a row once the title is marked watched, so unmarking doesn't bring it back", async () => {
  let watchedIds: number[] = [];
  const wrapper = ({ children }: { children: ReactNode }) => wrapperWith(watchedIds)({ children });
  const { result, rerender } = renderHook(() => useAbandoned(), { wrapper });
  await waitFor(() => expect(result.current.hasLoaded).toBe(true));

  watchedIds = [20]; // marked watched: the server deleted the shelf row
  rerender();
  await waitFor(() => expect(result.current.abandoned.map((a) => a.id)).toEqual([10]));
  watchedIds = []; // unmarked
  rerender();
  expect(result.current.abandoned.map((a) => a.id)).toEqual([10]);
  await act(async () => { await result.current.remove(20, "movie"); });
  expect(mockDelete).not.toHaveBeenCalled(); // no request for a row that's gone
});

it("applies a snapshot to its rows", async () => {
  const { result } = renderHook(() => useAbandoned(), { wrapper: wrapperWith([]) });
  await waitFor(() => expect(result.current.hasLoaded).toBe(true));
  act(() => result.current.applySnapshot(10, "movie", { title: "Fresh", posterPath: "/p.jpg", voteAverage: 8.1 }));
  expect(result.current.abandoned[0]).toMatchObject({ id: 10, title: "Fresh", posterPath: "/p.jpg", voteAverage: 8.1 });
});
