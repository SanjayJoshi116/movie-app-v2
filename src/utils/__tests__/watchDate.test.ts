import type { Dayjs } from "dayjs";
import { isUnpickableDay, watchedAtFor } from "../watchDate";

// The DatePicker's day objects: only year(), month() and date() are read.
const day = (y: number, m: number, d: number) => ({ year: () => y, month: () => m, date: () => d }) as unknown as Dayjs;

const now = new Date(2026, 11, 11, 9, 30); // 11 December 2026, 09:30 local

describe("watchedAtFor (watch-date-picker)", () => {
  it("is undefined for Today", () => {
    expect(watchedAtFor("today", null, now)).toBeUndefined();
  });

  it("is noon local of the day before for Yesterday", () => {
    expect(watchedAtFor("yesterday", null, now)).toBe(new Date(2026, 11, 10, 12).toISOString());
  });

  it("crosses a month and a year boundary", () => {
    expect(watchedAtFor("yesterday", null, new Date(2027, 0, 1, 0, 5))).toBe(new Date(2026, 11, 31, 12).toISOString());
  });

  it("is noon local of a picked day", () => {
    expect(watchedAtFor("pick", day(2016, 1, 14), now)).toBe(new Date(2016, 1, 14, 12).toISOString());
  });

  it("treats a picked today as now, since its noon can be ahead of the clock", () => {
    expect(watchedAtFor("pick", day(2026, 11, 11), now)).toBeUndefined();
  });

  it("is undefined when Pick a date has no day", () => {
    expect(watchedAtFor("pick", undefined, now)).toBeUndefined();
  });
});

describe("isUnpickableDay", () => {
  it("refuses days after today and before 1900", () => {
    const today = new Date();
    expect(isUnpickableDay(day(today.getFullYear(), today.getMonth(), today.getDate()))).toBe(false);
    expect(isUnpickableDay(day(today.getFullYear() + 1, 0, 1))).toBe(true);
    expect(isUnpickableDay(day(1899, 11, 31))).toBe(true);
    expect(isUnpickableDay(day(1900, 0, 1))).toBe(false);
  });
});
