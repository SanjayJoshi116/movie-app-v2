/**
 * Pinned titles, newest pin first, and the rest in the order given
 * (watchlist-pins): the Watchlist page's Pinned band and Home's picks.
 */
export function splitPinned<T extends { pinnedAt?: string | null }>(items: readonly T[]): { pinned: T[]; rest: T[] } {
  const pinned: T[] = [];
  const rest: T[] = [];
  for (const item of items) (item.pinnedAt ? pinned : rest).push(item);
  pinned.sort((a, b) => (b.pinnedAt ?? "").localeCompare(a.pinnedAt ?? ""));
  return { pinned, rest };
}
