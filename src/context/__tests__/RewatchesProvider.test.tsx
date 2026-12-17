import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import userApi, { deleteRewatch, getRewatchCount, logRewatch } from "../../api/userApi";
import type { RewatchDTO } from "../../types/domain";
import { AuthContext } from "../AuthContext";
import { useRewatches } from "../RewatchesContext";
import { RewatchesProvider } from "../RewatchesProvider";

// rewatches: loaded on first use, and gone with their title's watch.

jest.mock("../../api/userApi", () => ({
  __esModule: true,
  default: { get: jest.fn(), interceptors: { request: { use: jest.fn() }, response: { use: jest.fn() } } },
  currentSessionGeneration: () => 1,
  isCurrentSession: () => true,
  SessionEndedError: class extends Error {},
  logRewatch: jest.fn(), deleteRewatch: jest.fn(), getRewatchCount: jest.fn(),
}));
let mockWatchedList: { id: number; type: string }[];
jest.mock("../WatchedContext", () => ({ useWatchedContext: () => ({ watchedList: mockWatchedList }) }));

const get = userApi.get as jest.Mock;
const row = (id: number, mediaId: number, watchedAt: string): RewatchDTO => ({
  id, mediaId, mediaType: "movie", watchedAt, watchedTz: "", runtimeMinutes: null, platform: null,
});
const HEAT_2024 = row(1, 949, "2024-01-01T12:00:00Z");
const HEAT_2022 = row(2, 949, "2022-01-01T12:00:00Z");
const PULP = row(3, 680, "2023-01-01T12:00:00Z");
const ids = (rows: RewatchDTO[]) => rows.map((r) => r.id);

function start(wanted = true) {
  const auth = { isAuthenticated: true, user: { id: 1 } };
  const wrapper = ({ children }: { children: ReactNode }) => (
    <AuthContext.Provider value={auth as never}><RewatchesProvider>{children}</RewatchesProvider></AuthContext.Provider>
  );
  return renderHook(() => useRewatches(wanted), { wrapper });
}

async function loaded() {
  const view = start();
  await waitFor(() => expect(view.result.current.hasLoaded).toBe(true));
  return view;
}

beforeEach(() => {
  mockWatchedList = [{ id: 949, type: "movie" }, { id: 680, type: "movie" }];
  get.mockResolvedValue({ data: { results: [HEAT_2024, PULP, HEAT_2022], next: null } });
});

it("loads only once a page wants them, and asks the server for one title's count until then", async () => {
  (getRewatchCount as jest.Mock).mockResolvedValue(2);
  const { result } = start(false);
  expect(get).not.toHaveBeenCalled();
  await expect(result.current.countFor(949, "movie")).resolves.toBe(2);
  expect(getRewatchCount).toHaveBeenCalledWith(949, "movie");
  await act(async () => { await result.current.quietReload(); });
  expect(get).not.toHaveBeenCalled();
});

it("counts from the loaded list", async () => {
  const { result } = await loaded();
  expect(ids(result.current.rewatchesOf(949, "movie"))).toEqual([1, 2]);
  expect(result.current.rewatchesOf(949, "tv")).toEqual([]);
  await expect(result.current.countFor(949, "movie")).resolves.toBe(2);
  expect(getRewatchCount).not.toHaveBeenCalled();
});

it("puts a new rewatch in date order, and says when it was already there", async () => {
  const { result } = await loaded();
  const added = row(9, 949, "2023-06-01T12:00:00Z");
  (logRewatch as jest.Mock)
    .mockResolvedValueOnce({ data: added, status: 201 }).mockResolvedValueOnce({ data: added, status: 200 });
  const input = { mediaId: 949, mediaType: "movie" as const, watchedAt: added.watchedAt };
  const answers: boolean[] = [];
  await act(async () => { answers.push(await result.current.log(input)); });
  await act(async () => { answers.push(await result.current.log(input)); });
  expect(answers).toEqual([true, false]);
  expect(ids(result.current.rewatches)).toEqual([1, 9, 3, 2]);
});

it("removes one, also when another tab already did", async () => {
  const { result } = await loaded();
  (deleteRewatch as jest.Mock).mockResolvedValueOnce({}).mockRejectedValueOnce({ response: { status: 404 } })
    .mockRejectedValueOnce({ response: { status: 503 } });
  await act(async () => { await result.current.remove(HEAT_2022); });
  await act(async () => { await result.current.remove(PULP); });
  expect(ids(result.current.rewatches)).toEqual([1]);
  await act(async () => { await expect(result.current.remove(HEAT_2024)).rejects.toBeDefined(); });
  expect(ids(result.current.rewatches)).toEqual([1]);
});

it("drops a title's rewatches when its watch goes, and only those", async () => {
  const { result, rerender } = await loaded();
  mockWatchedList = [{ id: 680, type: "movie" }];
  rerender();
  await waitFor(() => expect(ids(result.current.rewatches)).toEqual([3]));
});

it("keeps rewatches that arrive before their watch does", async () => {
  mockWatchedList = [{ id: 680, type: "movie" }];
  const { result, rerender } = await loaded();
  mockWatchedList = [{ id: 680, type: "movie" }, { id: 949, type: "movie" }];
  rerender();
  expect(ids(result.current.rewatches)).toEqual([1, 3, 2]);
});

it("after a failed load, a logged rewatch isn't counted alone: everything loads again", async () => {
  get.mockRejectedValueOnce(new Error("down"));
  const { result } = start();
  await waitFor(() => expect(result.current.error).toBe(true));
  let release!: () => void;
  get.mockImplementationOnce(() => new Promise((resolve) => {
    release = () => resolve({ data: { results: [HEAT_2024, PULP, HEAT_2022], next: null } });
  }));
  (logRewatch as jest.Mock).mockResolvedValue({ data: HEAT_2024, status: 201 });
  await act(async () => { await result.current.log({ mediaId: 949, mediaType: "movie" }); });
  expect(result.current.rewatchesOf(949, "movie")).toEqual([]);
  await act(async () => { release(); });
  await waitFor(() => expect(ids(result.current.rewatchesOf(949, "movie"))).toEqual([1, 2]));
  expect(result.current.error).toBe(false);
});
