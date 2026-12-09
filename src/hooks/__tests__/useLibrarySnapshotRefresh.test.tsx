import React, { StrictMode } from "react";
import { renderHook, waitFor } from "@testing-library/react";
import { refreshSnapshot } from "../../api/userApi";
import { AbandonedContext } from "../../context/AbandonedContext";
import { ListsContext } from "../../context/ListsContext";
import { RatingsContext } from "../../context/RatingsContext";
import { WatchedContext } from "../../context/WatchedContext";
import { WatchlistContext } from "../../context/WatchlistContext";
import { useLibrarySnapshotRefresh } from "../useLibrarySnapshotRefresh";
import type { LoadedSnapshot } from "../../utils/librarySnapshot";

// library-snapshots: the detail pages' trigger.

jest.mock("../../api/userApi", () => ({
  __esModule: true,
  refreshSnapshot: jest.fn(),
  currentSessionGeneration: () => 1,
  isCurrentSession: () => true,
}));

const entry = { id: 550, type: "movie", title: "Fight Club", posterPath: null, voteAverage: 0, addedAt: "x" };
const loaded: LoadedSnapshot = { title: "Fight Club", posterPath: "/fc.jpg", voteAverage: 8.4 };

function makeContexts(watchlistRows: unknown[] = [], loading = false) {
  return {
    watchlist: { watchlist: watchlistRows, isLoading: loading, applySnapshot: jest.fn() },
    watched: { watchedList: [], isLoading: false, applySnapshot: jest.fn() },
    ratings: { ratings: {}, isLoading: false, applySnapshot: jest.fn() },
    lists: { lists: [], isLoading: false, applySnapshot: jest.fn() },
  };
}

type Ctx = ReturnType<typeof makeContexts>;

function wrapperFor(ctx: Ctx) {
  return ({ children }: { children: React.ReactNode }) => (
    <StrictMode>
      <WatchlistContext.Provider value={ctx.watchlist as never}>
        <WatchedContext.Provider value={ctx.watched as never}>
          <RatingsContext.Provider value={ctx.ratings as never}>
            <ListsContext.Provider value={ctx.lists as never}>{children}</ListsContext.Provider>
          </RatingsContext.Provider>
        </WatchedContext.Provider>
      </WatchlistContext.Provider>
    </StrictMode>
  );
}

const mockRefresh = refreshSnapshot as jest.Mock;

beforeEach(() => {
  mockRefresh.mockReset();
  mockRefresh.mockResolvedValue({ data: { updated: 1 } });
});

const flush = () => new Promise((r) => setTimeout(r, 0));

it("sends one update for a stale stored copy and applies it everywhere", async () => {
  const ctx = makeContexts([entry]);
  const { rerender } = renderHook(
    ({ l }: { l: LoadedSnapshot | null }) => useLibrarySnapshotRefresh("movie", 550, l),
    { wrapper: wrapperFor(ctx), initialProps: { l: loaded } },
  );
  rerender({ l: { ...loaded } });
  await waitFor(() => expect(ctx.watchlist.applySnapshot).toHaveBeenCalled());
  expect(mockRefresh).toHaveBeenCalledTimes(1);
  const fields = { title: "Fight Club", posterPath: "/fc.jpg", voteAverage: 8.4 };
  expect(mockRefresh).toHaveBeenCalledWith(550, "movie", fields);
  for (const c of [ctx.watchlist, ctx.watched, ctx.ratings, ctx.lists]) {
    expect(c.applySnapshot).toHaveBeenCalledWith(550, "movie", fields);
  }
});

it("sends nothing when the stored copy is current", async () => {
  const ctx = makeContexts([{ ...entry, posterPath: "/fc.jpg", voteAverage: 8.4 }]);
  renderHook(() => useLibrarySnapshotRefresh("movie", 550, loaded), { wrapper: wrapperFor(ctx) });
  await flush();
  expect(mockRefresh).not.toHaveBeenCalled();
});

it("sends nothing for a title not in the library", async () => {
  const ctx = makeContexts([]);
  renderHook(() => useLibrarySnapshotRefresh("movie", 550, loaded), { wrapper: wrapperFor(ctx) });
  await flush();
  expect(mockRefresh).not.toHaveBeenCalled();
});

it("waits for the library to load", async () => {
  const ctx = makeContexts([entry], true);
  renderHook(() => useLibrarySnapshotRefresh("movie", 550, loaded), { wrapper: wrapperFor(ctx) });
  await flush();
  expect(mockRefresh).not.toHaveBeenCalled();
});

it("stays silent and applies nothing when the update fails", async () => {
  mockRefresh.mockRejectedValue(new Error("down"));
  const ctx = makeContexts([entry]);
  renderHook(() => useLibrarySnapshotRefresh("movie", 550, loaded), { wrapper: wrapperFor(ctx) });
  await waitFor(() => expect(mockRefresh).toHaveBeenCalledTimes(1));
  await flush();
  expect(ctx.watchlist.applySnapshot).not.toHaveBeenCalled();
});

it("refreshes a title stored only on the Didn't finish shelf", async () => {
  const ctx = makeContexts();
  const shelf = { abandoned: [entry], isLoading: false, applySnapshot: jest.fn() };
  const Base = wrapperFor(ctx);
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <Base><AbandonedContext.Provider value={shelf as never}>{children}</AbandonedContext.Provider></Base>
  );
  renderHook(() => useLibrarySnapshotRefresh("movie", 550, loaded), { wrapper });
  await waitFor(() => expect(shelf.applySnapshot).toHaveBeenCalledWith(550, "movie", {
    title: "Fight Club", posterPath: "/fc.jpg", voteAverage: 8.4,
  }));
  expect(mockRefresh).toHaveBeenCalledTimes(1);
});
