import type { WatchedEntry } from "../types";
import { isoDateInTz, localISODate } from "./formatDate";

export interface OnThisDayItem {
  entry: WatchedEntry;
  yearsAgo: number;
}

const isLeapYear = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

const parts = (iso: string) => iso.split("-").map(Number) as [number, number, number];

/**
 * Titles watched on today's month and day in an earlier year (personal-home,
 * "On this day"). A watch's day is the day in the zone it was logged in (the
 * device's when blank), today is the device's. A 29 February watch shows on
 * 28 February in a year without one. Newest first, at most `limit`.
 */
export function onThisDay(watched: readonly WatchedEntry[], now: Date, limit = 8): OnThisDayItem[] {
  const [ty, tm, td] = parts(localISODate(now));
  const leapDayToday = tm === 2 && td === 28 && !isLeapYear(ty);
  const found: OnThisDayItem[] = [];
  for (const entry of watched) {
    const day = isoDateInTz(entry.watchedAt, entry.watchedTz);
    if (!day) continue;
    const [y, m, d] = parts(day);
    if (y >= ty) continue;
    if ((m === tm && d === td) || (leapDayToday && m === 2 && d === 29)) {
      found.push({ entry, yearsAgo: ty - y });
    }
  }
  return found
    .sort((a, b) => b.entry.watchedAt.localeCompare(a.entry.watchedAt))
    .slice(0, limit);
}

export const yearsAgoLabel = (n: number) => (n === 1 ? "1 year ago" : `${n} years ago`);
