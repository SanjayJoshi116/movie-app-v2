/**
 * Library changes reach the user's other tabs (cross-tab-library-sync).
 *
 * After a successful write, userApi's response interceptor announces which
 * collections it changed; every other tab of the app signed in to the same
 * account reloads them in the background (`CrossTabSync`). Only collection
 * names and the account id cross tabs, never library data. Sign-in and
 * sign-out stay on `storage` events (AuthProvider).
 *
 * A BroadcastChannel never delivers a message to the object that posted it,
 * so a tab doesn't reload its own change. Without BroadcastChannel (old
 * browsers, Jest's jsdom) announce and subscribe do nothing.
 */

export const SYNC_COLLECTIONS = [
  "watched", "rewatches", "watchlist", "ratings", "abandoned", "lists",
  "followed", "followedStudios", "services", "muted", "dismissed", "hiddenPeople", "episodeProgress", "notifications",
] as const;

export type SyncCollection = (typeof SYNC_COLLECTIONS)[number];

export interface SyncMessage {
  v: 1;
  userId: number;
  collections: SyncCollection[];
}

const CHANNEL_NAME = "cinedb-library";

/** Writes within this window are sent as one message (an import's chunks). */
export const ANNOUNCE_COALESCE_MS = 500;

/**
 * What a successful write changed, from its method and path (relative to the
 * API base). Reads and paths outside the library announce nothing; neither
 * does the single-title snapshot refresh, which only touches stored titles and
 * posters and runs on every tab's own detail-page visit.
 */
export function collectionsForWrite(method: string | undefined, url: string | undefined): SyncCollection[] {
  const verb = method?.toLowerCase();
  if (!url || !verb || verb === "get") return [];
  const path = url.split("?")[0] ?? "";
  const has = (prefix: string) => path.startsWith(prefix);
  if (has("/auth/clear-library/")) return [...SYNC_COLLECTIONS];
  // A watched add (single or bulk) drops the title's Didn't finish row on the
  // server; unmarking, editing and bulk removes leave the shelf alone.
  if (path === "/watched/" || path === "/watched/bulk/") return verb === "post" ? ["watched", "abandoned"] : ["watched"];
  // Removing a watch removes its rewatches. Other tabs can't tell that from the
  // watched list alone: the title may be marked again before they reload it.
  if (has("/watched/")) return verb === "delete" || path === "/watched/bulk-remove/" ? ["watched", "rewatches"] : ["watched"];
  if (has("/rewatches/")) return ["rewatches"];
  if (has("/watchlist/")) return ["watchlist"];
  if (has("/ratings/")) return ["ratings"];
  if (has("/abandoned/")) return ["abandoned"];
  if (has("/lists/")) return ["lists"];
  // The poster repair (library-repair): no ratings, they store no poster.
  if (path === "/library/snapshot/bulk/") return ["watchlist", "watched", "lists", "abandoned"];
  if (has("/followed-people/")) return ["followed", "notifications"];
  if (has("/follow-suggestions/hidden/")) return ["hiddenPeople"];
  if (has("/followed-companies/")) return ["followedStudios", "notifications"];
  if (has("/my-services/")) return ["services"];
  if (has("/episode-progress/")) return ["episodeProgress"]; // its event refreshes the bell
  if (has("/notifications/mark-seen/")) return ["notifications"];
  if (has("/notifications/muted/")) return ["muted", "notifications"];
  if (has("/recommendations/dismissed/")) return ["dismissed"];
  return [];
}

let channel: BroadcastChannel | null | undefined;

// A batch still waiting when the page is hidden or closed goes out at once:
// its timer dies with the page, and a change made just before closing the tab
// would otherwise never reach the others. Set up once, with the channel.
const flushIfHidden = () => { if (document.visibilityState === "hidden") flush(); };

function getChannel(): BroadcastChannel | null {
  if (channel === undefined) {
    channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(CHANNEL_NAME);
    if (channel) {
      window.addEventListener("pagehide", flush);
      document.addEventListener("visibilitychange", flushIfHidden);
    }
  }
  return channel;
}

interface Pending {
  userId: number;
  isCurrent: () => boolean;
  collections: Set<SyncCollection>;
  timer: ReturnType<typeof setTimeout>;
}

let pending: Pending | null = null;

function flush() {
  const batch = pending;
  pending = null;
  if (!batch) return;
  clearTimeout(batch.timer);
  // The session that made the writes ended meanwhile: nothing to tell.
  if (!batch.isCurrent()) return;
  const message: SyncMessage = { v: 1, userId: batch.userId, collections: [...batch.collections] };
  try {
    getChannel()?.postMessage(message);
  } catch {
    // A closed channel: nothing to send through. Pending batches go out on
    // pagehide, before the channel closes, so this is not the normal path.
  }
}

/**
 * Tell the other tabs these collections changed for `userId`. Writes within
 * ANNOUNCE_COALESCE_MS go out as one message; `isCurrent` is checked when it
 * is sent, so a sign-out in between drops it.
 */
export function announce(collections: SyncCollection[], userId: number, isCurrent: () => boolean): void {
  if (collections.length === 0 || !getChannel()) return;
  if (pending && pending.userId !== userId) flush();
  if (!pending) {
    pending = { userId, isCurrent, collections: new Set(), timer: setTimeout(flush, ANNOUNCE_COALESCE_MS) };
  }
  pending.isCurrent = isCurrent;
  collections.forEach((c) => pending!.collections.add(c));
}

function isSyncMessage(data: unknown): data is SyncMessage {
  if (typeof data !== "object" || data === null) return false;
  const m = data as Partial<SyncMessage>;
  return m.v === 1 && typeof m.userId === "number" && Array.isArray(m.collections)
    && m.collections.every((c) => (SYNC_COLLECTIONS as readonly string[]).includes(c));
}

/** Calls `handler` with each well-formed message from another tab; returns the unsubscribe. */
export function subscribe(handler: (message: SyncMessage) => void): () => void {
  const ch = getChannel();
  if (!ch) return () => undefined;
  const onMessage = (event: MessageEvent) => {
    if (isSyncMessage(event.data)) handler(event.data);
  };
  ch.addEventListener("message", onMessage);
  return () => ch.removeEventListener("message", onMessage);
}

/** Tests only: forget the channel and any pending batch. */
export function resetCrossTabSyncForTests(): void {
  window.removeEventListener("pagehide", flush);
  document.removeEventListener("visibilitychange", flushIfHidden);
  if (pending) clearTimeout(pending.timer);
  pending = null;
  channel?.close();
  channel = undefined;
}
