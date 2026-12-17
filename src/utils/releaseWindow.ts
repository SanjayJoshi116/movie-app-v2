import { localISODate } from "./formatDate";

/** Days the Release Calendar looks ahead. */
export const RELEASE_WINDOW_DAYS = 7;

/** The calendar's window in the device's days: today and RELEASE_WINDOW_DAYS later. */
export function releaseWindow(): { today: string; future: string } {
  return {
    today: localISODate(new Date()),
    future: localISODate(new Date(Date.now() + RELEASE_WINDOW_DAYS * 24 * 60 * 60 * 1000)),
  };
}
