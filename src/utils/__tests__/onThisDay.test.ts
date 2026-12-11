import { onThisDay, yearsAgoLabel } from "../onThisDay";
import type { WatchedEntry } from "../../types";

// personal-home: "On this day" (the personal-home spec's scenario).

const entry = (id: number, watchedAt: string, watchedTz = ""): WatchedEntry => ({
  id, type: "movie", title: `Title ${id}`, posterPath: null, voteAverage: 0, watchedAt, watchedTz,
});

// Noon local: the device's day is 11 December 2026 whatever the test machine's zone.
const NOW = new Date(2026, 11, 11, 12, 0, 0);

it("lists titles watched on today's day in earlier years, newest first", () => {
  const items = onThisDay([
    entry(1, "2023-12-11T12:00:00Z", "UTC"),
    entry(2, "2025-12-11T12:00:00Z", "UTC"),
    entry(3, "2025-12-12T12:00:00Z", "UTC"),
  ], NOW);
  expect(items.map((i) => [i.entry.id, i.yearsAgo])).toEqual([[2, 1], [1, 3]]);
});

it("leaves out this year's watches", () => {
  expect(onThisDay([entry(1, "2026-12-11T09:00:00Z", "UTC")], NOW)).toEqual([]);
});

it("takes the day in the zone the watch was logged in", () => {
  // 23:30 on 11 December in New York is 04:30 UTC on the 12th.
  const items = onThisDay([entry(949, "2023-12-12T04:30:00Z", "America/New_York")], NOW);
  expect(items.map((i) => i.entry.id)).toEqual([949]);
  // The same instant logged in Kolkata is the 12th there: not today.
  expect(onThisDay([entry(949, "2023-12-12T04:30:00Z", "Asia/Kolkata")], NOW)).toEqual([]);
});

it("shows a 29 February watch on 28 February in a year without one", () => {
  const feb28 = new Date(2027, 1, 28, 12, 0, 0);
  expect(onThisDay([entry(1, "2024-02-29T12:00:00Z", "UTC")], feb28).map((i) => i.yearsAgo)).toEqual([3]);
  const leapFeb28 = new Date(2028, 1, 28, 12, 0, 0);
  expect(onThisDay([entry(1, "2024-02-29T12:00:00Z", "UTC")], leapFeb28)).toEqual([]);
});

it("caps the list", () => {
  const many = Array.from({ length: 12 }, (_, i) => entry(i + 1, `${2010 + i}-12-11T12:00:00Z`, "UTC"));
  expect(onThisDay(many, NOW)).toHaveLength(8);
});

it("labels the years", () => {
  expect(yearsAgoLabel(1)).toBe("1 year ago");
  expect(yearsAgoLabel(3)).toBe("3 years ago");
});
