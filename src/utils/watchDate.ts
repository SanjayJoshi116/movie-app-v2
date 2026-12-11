// Uses only the day objects antd's DatePicker hands over; dayjs itself is
// antd's dependency, imported here for its type alone.
import type { Dayjs } from "dayjs";

export type WatchedWhen = "today" | "yesterday" | "pick";
export const WHEN_OPTIONS: { label: string; value: WatchedWhen }[] = [
  { label: "Today", value: "today" },
  { label: "Yesterday", value: "yesterday" },
  { label: "Pick a date", value: "pick" },
];

/** Noon of a calendar day in the device's zone, as an instant: 12 h from
 *  either midnight, so the watch reads as that day wherever it's shown. */
function noonOf(year: number, month: number, day: number): string {
  return new Date(year, month, day, 12).toISOString();
}

/**
 * The watch time to send (watch-date-picker), or undefined for "now". Read
 * when confirming, not when the dialog opened, so one left open over midnight
 * still means the day before the save. A picked today is "now": its noon can
 * still be ahead of the clock, which the server refuses.
 */
export function watchedAtFor(when: WatchedWhen, picked: Dayjs | null | undefined, now = new Date()): string | undefined {
  if (when === "yesterday") return noonOf(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (when !== "pick" || !picked) return undefined;
  const isToday = picked.year() === now.getFullYear() && picked.month() === now.getMonth() && picked.date() === now.getDate();
  return isToday ? undefined : noonOf(picked.year(), picked.month(), picked.date());
}

/** Days after the device's today and before 1900 can't be picked. */
export function isUnpickableDay(day: Dayjs): boolean {
  const now = new Date();
  const key = day.year() * 10000 + day.month() * 100 + day.date();
  const today = now.getFullYear() * 10000 + now.getMonth() * 100 + now.getDate();
  return key > today || day.year() < 1900;
}
