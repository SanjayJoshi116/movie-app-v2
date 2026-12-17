// cross-tab-library-sync: another tab's change reloads the matching
// collections once per batch, only for the same account, and a hidden tab
// waits until it is shown.
import React from "react";
import { act, render } from "@testing-library/react";
import { CrossTabSync, RECEIVE_BATCH_MS } from "../CrossTabSync";
import { AuthContext } from "../../context/AuthContext";
import { WatchedContext } from "../../context/WatchedContext";
import { RewatchesContext } from "../../context/RewatchesContext";
import { WatchlistContext } from "../../context/WatchlistContext";
import { RatingsContext } from "../../context/RatingsContext";
import { AbandonedContext } from "../../context/AbandonedContext";
import { ListsContext } from "../../context/ListsContext";
import { FollowedPeopleContext } from "../../context/FollowedPeopleContext";
import { MutedTitlesContext } from "../../context/MutedTitlesContext";
import { MyServicesContext } from "../../context/MyServicesContext";
import { NotificationsContext } from "../../hooks/useNotifications";
import { notifyEpisodeProgressChanged } from "../../hooks/useEpisodeProgress";
import { resetCrossTabSyncForTests } from "../../utils/crossTabSync";
import { FakeBroadcastChannel, installFakeBroadcastChannel } from "../../testUtils/fakeBroadcastChannel";

jest.mock("../../hooks/useEpisodeProgress", () => ({ notifyEpisodeProgressChanged: jest.fn() }));
jest.mock("../../hooks/useDismissedRecommendations", () => ({ notifyDismissedChanged: jest.fn() }));

type AnyContext = React.Context<unknown>;

const resolved = () => jest.fn(() => Promise.resolve());
type FakeName = "watched" | "rewatches" | "watchlist" | "ratings" | "abandoned" | "lists" | "followed" | "services" | "muted" | "notifications";
let fakes: Record<FakeName, jest.Mock>;
let otherTab: FakeBroadcastChannel;
let uninstall: () => void;
let visibility: DocumentVisibilityState;

function renderSync(user: { id: number } | null) {
  fakes = {
    watched: resolved(), rewatches: resolved(), watchlist: resolved(), ratings: resolved(), abandoned: resolved(), lists: resolved(),
    followed: jest.fn(), services: jest.fn(), muted: jest.fn(), notifications: jest.fn(),
  };
  const nest = (pairs: [AnyContext, unknown][], child: React.ReactNode) =>
    pairs.reduceRight<React.ReactNode>((acc, [ctx, value]) => React.createElement(ctx.Provider, { value }, acc), child);
  return render(nest([
    [AuthContext as unknown as AnyContext, { user, isAuthenticated: user !== null }],
    [WatchedContext as unknown as AnyContext, { reload: fakes.watched }],
    [RewatchesContext as unknown as AnyContext, { quietReload: fakes.rewatches }],
    [WatchlistContext as unknown as AnyContext, { reload: fakes.watchlist }],
    [RatingsContext as unknown as AnyContext, { reload: fakes.ratings }],
    [AbandonedContext as unknown as AnyContext, { reload: fakes.abandoned }],
    [ListsContext as unknown as AnyContext, { reloadLists: fakes.lists }],
    [FollowedPeopleContext as unknown as AnyContext, { quietReload: fakes.followed }],
    [MyServicesContext as unknown as AnyContext, { quietReload: fakes.services }],
    [MutedTitlesContext as unknown as AnyContext, { quietReload: fakes.muted }],
    [NotificationsContext as unknown as AnyContext, { refresh: fakes.notifications }],
  ], <CrossTabSync />));
}

async function send(userId: number, collections: string[]) {
  await act(async () => {
    otherTab.postMessage({ v: 1, userId, collections });
    await Promise.resolve();
  });
}

async function wait(ms: number) {
  await act(async () => { jest.advanceTimersByTime(ms); });
}

beforeEach(() => {
  jest.useFakeTimers();
  uninstall = installFakeBroadcastChannel();
  resetCrossTabSyncForTests();
  otherTab = new FakeBroadcastChannel("cinedb-library");
  visibility = "visible";
  jest.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
  (notifyEpisodeProgressChanged as jest.Mock).mockClear();
});

afterEach(() => {
  jest.restoreAllMocks();
  resetCrossTabSyncForTests();
  uninstall();
  jest.useRealTimers();
});

test("the same account's change reloads each named collection once per batch, quietly", async () => {
  renderSync({ id: 5 });
  await send(5, ["watched", "abandoned"]);
  await send(5, ["watched", "notifications", "episodeProgress"]);
  await wait(RECEIVE_BATCH_MS);
  expect(fakes.watched).toHaveBeenCalledTimes(1);
  expect(fakes.watched).toHaveBeenCalledWith({ quiet: true });
  expect(fakes.abandoned).toHaveBeenCalledWith({ quiet: true });
  expect(fakes.notifications).toHaveBeenCalledTimes(1);
  expect(notifyEpisodeProgressChanged).toHaveBeenCalledTimes(1);
  expect(fakes.watchlist).not.toHaveBeenCalled();
  expect(fakes.followed).not.toHaveBeenCalled();
});

test("a services change in another tab reloads them", async () => {
  renderSync({ id: 5 });
  await send(5, ["services"]);
  await wait(RECEIVE_BATCH_MS);
  expect(fakes.services).toHaveBeenCalledTimes(1);
});

test("another account's change is ignored", async () => {
  renderSync({ id: 5 });
  await send(6, ["watched"]);
  await wait(RECEIVE_BATCH_MS);
  expect(fakes.watched).not.toHaveBeenCalled();
});

test("a signed-out tab ignores every message", async () => {
  renderSync(null);
  await send(5, ["watched"]);
  await wait(RECEIVE_BATCH_MS);
  expect(fakes.watched).not.toHaveBeenCalled();
});

test("a hidden tab waits until shown, then reloads once", async () => {
  visibility = "hidden";
  renderSync({ id: 5 });
  for (let i = 0; i < 5; i += 1) await send(5, ["ratings", "lists"]);
  await wait(RECEIVE_BATCH_MS * 10);
  expect(fakes.ratings).not.toHaveBeenCalled();
  visibility = "visible";
  await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
  await wait(RECEIVE_BATCH_MS);
  expect(fakes.ratings).toHaveBeenCalledTimes(1);
  expect(fakes.lists).toHaveBeenCalledWith({ quiet: true });
  expect(fakes.lists).toHaveBeenCalledTimes(1);
});

test("signing out drops a pending batch", async () => {
  const view = renderSync({ id: 5 });
  await send(5, ["watchlist", "followed", "muted"]);
  view.unmount();
  await wait(RECEIVE_BATCH_MS);
  expect(fakes.watchlist).not.toHaveBeenCalled();
});

test("a collection reloads one at a time; messages meanwhile cause one more reload", async () => {
  renderSync({ id: 5 });
  let release!: () => void;
  fakes.watched.mockImplementationOnce(() => new Promise<void>((r) => { release = r; }));
  await send(5, ["watched"]);
  await wait(RECEIVE_BATCH_MS);
  for (let i = 0; i < 3; i += 1) {
    await send(5, ["watched"]);
    await wait(RECEIVE_BATCH_MS);
  }
  expect(fakes.watched).toHaveBeenCalledTimes(1);
  await act(async () => { release(); });
  expect(fakes.watched).toHaveBeenCalledTimes(2);
});

it("another tab's rewatch reloads only the rewatches", async () => {
  renderSync({ id: 1 });
  await send(1, ["rewatches"]);
  await act(async () => { jest.advanceTimersByTime(RECEIVE_BATCH_MS); });
  expect(fakes.rewatches).toHaveBeenCalledTimes(1);
  expect(fakes.watched).not.toHaveBeenCalled();
});
