/** `entry` placed before the first one that isn't newer: newest first, and a
 *  new entry ahead of an equal time, like the server's (-time, -id). One
 *  without a readable time goes first. */
export function insertNewestFirst<T>(list: T[], entry: T, timeOf: (row: T) => string): T[] {
  const at = Date.parse(timeOf(entry));
  const index = Number.isNaN(at) ? 0 : list.findIndex((i) => !(Date.parse(timeOf(i)) > at));
  if (index === -1) return [...list, entry];
  return [...list.slice(0, index), entry, ...list.slice(index)];
}
