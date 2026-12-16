import React from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { MyServicesProvider } from "../MyServicesContext";
import { AuthContext } from "../AuthContext";
import { useMyServices } from "../../hooks/useMyServices";
import { useBrowseFilters } from "../../hooks/useBrowseFilters";
import { addMyService, getMyServices, removeMyService, type ServiceInput } from "../../api/userApi";
import type { FilterValues } from "../../types";

// my-services: the provider's rules and the browse filter built on it.

jest.mock("../../api/userApi", () => ({
  __esModule: true,
  currentSessionGeneration: () => 0,
  isCurrentSession: () => true,
  SessionEndedError: class extends Error {},
  getMyServices: jest.fn(),
  addMyService: jest.fn(),
  removeMyService: jest.fn(),
}));
const mockGet = getMyServices as jest.Mock;
const mockAdd = addMyService as jest.Mock;
const mockRemove = removeMyService as jest.Mock;

const svc = (providerId: number, name: string): ServiceInput => ({ providerId, name, logoPath: null });
const saved = (s: ServiceInput) => ({ ...s, addedAt: "2026-12-01T10:00:00Z" });
const NETFLIX = svc(8, "Netflix");
const MUBI = svc(11, "MUBI");
const PRIME = svc(119, "Prime");

/** What the server holds; another device can change it behind the app's back. */
let onServer: ServiceInput[] = [];
const answer = () => Promise.resolve({ data: onServer.map(saved) });

let signedIn = true;
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <AuthContext.Provider value={{ isAuthenticated: signedIn } as never}>
    <MyServicesProvider>{children}</MyServicesProvider>
  </AuthContext.Provider>
);

beforeEach(() => {
  signedIn = true;
  onServer = [NETFLIX];
  mockGet.mockImplementation(answer);
  mockAdd.mockImplementation((s: ServiceInput) => { onServer = [...onServer, s]; return answer(); });
  mockRemove.mockImplementation((id: number) => { onServer = onServer.filter((s) => s.providerId !== id); return answer(); });
});

async function loadedHook() {
  const view = renderHook(() => useMyServices(), { wrapper });
  await waitFor(() => expect(view.result.current.loading).toBe(false));
  return view;
}
const ids = (list: { providerId: number }[]) => list.map((s) => s.providerId);

it("asks for the services only once something needs them", async () => {
  const { rerender } = renderHook(({ on }) => useMyServices(on), { wrapper, initialProps: { on: false } });
  expect(mockGet).not.toHaveBeenCalled();
  rerender({ on: true });
  await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(1));
});

it("two quick picks run one after the other, so an older answer can't land last", async () => {
  const { result } = await loadedHook();
  let finishFirst!: () => void;
  mockAdd.mockImplementationOnce((s: ServiceInput) => {
    onServer = [...onServer, s];
    const data = onServer.map(saved);
    return new Promise((resolve) => { finishFirst = () => resolve({ data }); });
  });
  let both!: Promise<unknown>;
  await act(async () => { both = Promise.all([result.current.add(MUBI), result.current.add(PRIME)]); });
  expect(mockAdd).toHaveBeenCalledTimes(1);
  await act(async () => { finishFirst(); await both; });
  expect(ids(result.current.services)).toEqual([8, 11, 119]);
});

it("a change keeps, and shows, what another device saved meanwhile", async () => {
  const { result } = await loadedHook();
  onServer = [NETFLIX, MUBI];
  await act(async () => { await result.current.add(PRIME); });
  expect(mockAdd).toHaveBeenCalledWith(PRIME);
  expect(ids(result.current.services)).toEqual([8, 11, 119]);
});

it("shows a change only once the server accepted it, and a failure leaves the list", async () => {
  const { result } = await loadedHook();
  let refuse!: (e: Error) => void;
  mockRemove.mockReturnValue(new Promise((_, reject) => { refuse = reject; }));
  let write!: Promise<unknown>;
  await act(async () => { write = result.current.remove(8).catch((e) => e); });
  expect(ids(result.current.services)).toEqual([8]);
  await act(async () => { refuse(new Error("down")); await write; });
  expect(ids(result.current.services)).toEqual([8]);
});

it("a failed reload leaves no services to read", async () => {
  const { result } = await loadedHook();
  mockGet.mockRejectedValue(new Error("down"));
  act(() => result.current.retry());
  await waitFor(() => expect(result.current.error).toBeTruthy());
  expect(result.current.services).toEqual([]);
});

it("forgets the list on sign-out", async () => {
  const { result, rerender } = await loadedHook();
  signedIn = false;
  rerender();
  await waitFor(() => expect(result.current.services).toEqual([]));
});

describe("the On my services filter", () => {
  const FILTERS = {
    yearFrom: "", yearTo: "", minRating: "", maxRating: "", language: "", minRuntime: "", maxRuntime: "",
    includeAdult: false, onMyServices: true,
  } satisfies FilterValues;
  const filterHook = (filters: FilterValues) =>
    renderHook(() => useBrowseFilters(filters, "popularity.desc", [], "movie"), { wrapper });

  it("asks for no services when the filter is off", async () => {
    const { result } = filterHook({ ...FILTERS, onMyServices: false });
    expect(mockGet).not.toHaveBeenCalled();
    expect(await result.current.discoverParams()).toBeNull();
  });

  it("holds the grid until the services are here, then asks for them in id order", async () => {
    mockGet.mockResolvedValue({ data: [saved(MUBI), saved(NETFLIX)] });
    const { result } = filterHook(FILTERS);
    const held = jest.fn();
    result.current.discoverParams().then(held, held);
    const waiting = result.current.discoverParams;
    await waitFor(() => expect(result.current.discoverParams).not.toBe(waiting));
    expect(await result.current.discoverParams()).toMatchObject({ with_watch_providers: "8|11", watch_region: "US" });
    expect(held).not.toHaveBeenCalled();
    expect(result.current.hasFilters).toBe(true);
  });

  it("counts as off with no services saved", async () => {
    mockGet.mockResolvedValue({ data: [] });
    const { result } = filterHook(FILTERS);
    await waitFor(() => expect(result.current.hasFilters).toBe(false));
    expect(await result.current.discoverParams()).toBeNull();
  });

  it("fails the grid's load when the services can't be loaded, and Retry asks again", async () => {
    mockGet.mockRejectedValueOnce(new Error("down"));
    const { result } = filterHook(FILTERS);
    await waitFor(() => expect(result.current.retryServices).not.toBeNull());
    await expect(result.current.discoverParams()).rejects.toThrow();
    act(() => result.current.retryServices?.());
    await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.retryServices).toBeNull());
    expect(result.current.hasFilters).toBe(true);
  });
});
