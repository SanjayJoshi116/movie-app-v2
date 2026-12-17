// cross-tab-library-sync: which writes announce what, coalescing, and
// nothing sent for a session that ended or without BroadcastChannel.
import {
  ANNOUNCE_COALESCE_MS, SYNC_COLLECTIONS, announce, collectionsForWrite, resetCrossTabSyncForTests, subscribe,
  type SyncMessage,
} from "../crossTabSync";
import { FakeBroadcastChannel, installFakeBroadcastChannel } from "../../testUtils/fakeBroadcastChannel";

describe("collectionsForWrite", () => {
  test.each([
    ["post", "/watched/", ["watched", "abandoned"]],
    ["delete", "/watched/12/", ["watched", "rewatches"]],
    ["delete", "/watched/clear/", ["watched", "rewatches"]],
    ["patch", "/watched/12/", ["watched"]],
    ["post", "/watched/bulk-remove/", ["watched", "rewatches"]],
    ["post", "/watched/bulk/", ["watched", "abandoned"]],
    ["post", "/watched/pin-zone/", ["watched"]],
    ["post", "/rewatches/", ["rewatches"]],
    ["delete", "/rewatches/4/", ["rewatches"]],
    ["post", "/rewatches/bulk/", ["rewatches"]],
    ["post", "/library/snapshot/bulk/", ["watchlist", "watched", "lists", "abandoned"]],
    ["patch", "/watchlist/3/", ["watchlist"]],
    ["post", "/watchlist/bulk-remove/", ["watchlist"]],
    ["put", "/ratings/4/", ["ratings"]],
    ["post", "/abandoned/bulk/", ["abandoned"]],
    ["post", "/lists/7/items/bulk/", ["lists"]],
    ["patch", "/followed-people/9/", ["followed", "notifications"]],
    ["post", "/followed-companies/", ["followedStudios", "notifications"]],
    ["delete", "/followed-companies/41077/", ["followedStudios", "notifications"]],
    ["post", "/my-services/", ["services"]],
    ["delete", "/my-services/8/", ["services"]],
    ["post", "/my-services/bulk/", ["services"]],
    ["post", "/episode-progress/1396/", ["episodeProgress", "notifications"]],
    ["post", "/notifications/mark-seen/", ["notifications"]],
    ["delete", "/notifications/muted/movie/5/", ["muted", "notifications"]],
    ["post", "/recommendations/dismissed/", ["dismissed"]],
    ["post", "/follow-suggestions/hidden/", ["hiddenPeople"]],
    ["delete", "/follow-suggestions/hidden/9/", ["hiddenPeople"]],
    ["post", "/follow-suggestions/hidden/bulk/", ["hiddenPeople"]],
    ["post", "/auth/clear-library/", [...SYNC_COLLECTIONS]],
  ])("%s %s", (method, url, expected) => {
    expect(collectionsForWrite(method, url)).toEqual(expected);
  });

  test.each([
    ["get", "/watched/?page=2"],
    ["post", "/library/snapshot/"],
    ["post", "/auth/login/"],
    ["patch", "/auth/profile/"],
    [undefined, "/watched/"],
    ["post", undefined],
  ])("%s %s announces nothing", (method, url) => {
    expect(collectionsForWrite(method, url)).toEqual([]);
  });
});

describe("announce", () => {
  let uninstall: () => void;
  let received: SyncMessage[];
  let listener: FakeBroadcastChannel;

  beforeEach(() => {
    jest.useFakeTimers();
    uninstall = installFakeBroadcastChannel();
    resetCrossTabSyncForTests();
    received = [];
    // Another tab's channel.
    listener = new FakeBroadcastChannel("cinedb-library");
    listener.addEventListener("message", (e) => received.push(e.data as SyncMessage));
  });

  afterEach(() => {
    resetCrossTabSyncForTests();
    uninstall();
    jest.useRealTimers();
  });

  async function settle() {
    jest.advanceTimersByTime(ANNOUNCE_COALESCE_MS);
    await Promise.resolve();
  }

  test("an import's chunks go out as one message", async () => {
    for (let i = 0; i < 3; i += 1) announce(["watched", "abandoned"], 5, () => true);
    announce(["ratings"], 5, () => true);
    await settle();
    expect(received).toEqual([{ v: 1, userId: 5, collections: ["watched", "abandoned", "ratings"] }]);
  });

  test("nothing is sent when the session ended before the batch went out", async () => {
    let current = true;
    announce(["watched"], 5, () => current);
    current = false;
    await settle();
    expect(received).toEqual([]);
  });

  test("a different account's write flushes the earlier batch first", async () => {
    announce(["watched"], 5, () => true);
    announce(["ratings"], 6, () => true);
    await settle();
    expect(received.map((m) => m.userId)).toEqual([5, 6]);
  });

  test("a pending batch goes out at once when the page is hidden or closed", async () => {
    announce(["watched"], 5, () => true);
    window.dispatchEvent(new Event("pagehide"));
    await Promise.resolve();
    expect(received).toEqual([{ v: 1, userId: 5, collections: ["watched"] }]);

    const spy = jest.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    announce(["ratings"], 5, () => true);
    document.dispatchEvent(new Event("visibilitychange"));
    await Promise.resolve();
    spy.mockRestore();
    expect(received).toHaveLength(2);
    // Nothing left for the timer to send.
    await settle();
    expect(received).toHaveLength(2);
  });

  test("subscribe ignores malformed messages and its own channel's posts", async () => {
    const seen: SyncMessage[] = [];
    const unsubscribe = subscribe((m) => seen.push(m));
    listener.postMessage({ v: 1, userId: 5, collections: ["watched"] });
    listener.postMessage({ v: 2, userId: 5, collections: ["watched"] });
    listener.postMessage({ v: 1, userId: 5, collections: ["everything"] });
    await Promise.resolve();
    announce(["watched"], 5, () => true);
    await settle();
    expect(seen).toEqual([{ v: 1, userId: 5, collections: ["watched"] }]);
    unsubscribe();
  });
});

test("without BroadcastChannel, announce and subscribe do nothing", () => {
  const g = globalThis as { BroadcastChannel?: unknown };
  const previous = g.BroadcastChannel;
  delete g.BroadcastChannel;
  resetCrossTabSyncForTests();
  expect(() => announce(["watched"], 5, () => true)).not.toThrow();
  const unsubscribe = subscribe(() => undefined);
  expect(() => unsubscribe()).not.toThrow();
  g.BroadcastChannel = previous;
  resetCrossTabSyncForTests();
});
