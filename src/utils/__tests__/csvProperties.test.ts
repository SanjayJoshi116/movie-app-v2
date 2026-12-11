import fc from "fast-check";
import { buildCSVString } from "../export";
import { cutChars, normalizeWatchedAt, parseCSV, parseId } from "../csvParse";
import { INT32_MAX } from "../../constants/limits";

// convention-guards (ci-pipeline spec, "Import parsers are checked with
// generated inputs"): properties over the import parsers. The seed is fixed,
// so a failure in CI reproduces locally with the same counterexample.
fc.configureGlobal({ seed: 20261211, numRuns: 300 });

// Cells the import bugs so far were made of: formula starts, quotes, line
// breaks, delimiters, emoji, a leading apostrophe.
const HOSTILE = ["=1+1", "+44 20", "-5", "@user", "\tx", "\rx", "'Salem's Lot", "'", "''", '"', 'a "quoted" word',
  "a,b", "a;b", "line\nbreak", "crlf\r\nbreak", "😀", "👩‍👩‍👧", "  padded  ", ""];
const cell = fc.oneof(fc.string({ unit: "grapheme" }), fc.string({ unit: "binary" }), fc.constantFrom(...HOSTILE));

describe("CSV round trip", () => {
  // Fixed header names (code writes them, they're never escaped) and at least
  // two columns. A row whose cells are all blank or whitespace is skipped by
  // parseCSV on purpose (a blank line), and no export writes one: every
  // exported row carries an id or a title. So each row gets one non-blank cell.
  const table = fc.integer({ min: 2, max: 5 }).chain((columns) =>
    fc.array(
      fc.tuple(fc.array(cell, { minLength: columns - 1, maxLength: columns - 1 }), fc.string({ minLength: 1 }).filter((s) => s.trim() !== ""))
        .map(([rest, anchor]) => [anchor, ...rest]),
      { minLength: 1, maxLength: 6 },
    ).map((rows) => ({ headers: Array.from({ length: columns }, (_, i) => `col_${i}`), rows })),
  );

  it("reads back every exported cell unchanged", () => {
    fc.assert(fc.property(table, ({ headers, rows }) => {
      const records = rows.map((cells) => Object.fromEntries(headers.map((h, i) => [h, cells[i]])));
      const parsed = parseCSV(buildCSVString(records));
      expect(parsed[0]).toEqual(headers);
      expect(parsed.slice(1)).toEqual(rows);
    }));
  });
});

describe("cutChars", () => {
  const loneSurrogates = (s: string) => (s.match(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g) ?? []).length;

  it("never exceeds its bound in code points, keeps a prefix, and splits no pair", () => {
    fc.assert(fc.property(fc.oneof(fc.string({ unit: "grapheme" }), fc.string({ unit: "binary" })), fc.nat(40), (s, max) => {
      const out = cutChars(s, max);
      expect(Array.from(out).length).toBeLessThanOrEqual(max);
      expect(s.startsWith(out)).toBe(true);
      // A lone surrogate already in the input isn't the cutter's doing.
      expect(loneSurrogates(out)).toBeLessThanOrEqual(loneSurrogates(s));
      // Input already within the bound comes back whole.
      expect(Array.from(s).length > max || out === s).toBe(true);
    }));
  });
});

describe("normalizeWatchedAt", () => {
  const NOW = Date.UTC(2026, 11, 11, 9, 30);
  // beforeEach, not beforeAll: CRA's Jest config has resetMocks on, which
  // empties the mock before every test, and Date.now() then returns undefined.
  beforeEach(() => { jest.spyOn(Date, "now").mockReturnValue(NOW); });
  afterEach(() => { jest.restoreAllMocks(); });

  const pad = (n: number, width = 2) => String(n).padStart(width, "0");
  // Written fields, real or not (30 February, hour 24), with or without a time and offset.
  const written = fc.record({
    year: fc.integer({ min: 1850, max: 2100 }),
    month: fc.integer({ min: 0, max: 13 }),
    day: fc.integer({ min: 0, max: 32 }),
    hour: fc.integer({ min: 0, max: 25 }),
    minute: fc.integer({ min: 0, max: 61 }),
    form: fc.constantFrom("date", "Z", "+05:30", "-0800", "none"),
  }).map(({ year, month, day, hour, minute, form }) => {
    const date = `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
    if (form === "date") return date;
    const time = `${date}T${pad(hour)}:${pad(minute)}`;
    return form === "none" ? time : `${time}${form}`;
  });

  const isRealDay = (iso: string) => {
    const [y, m, d] = iso.slice(0, 10).split("-").map(Number) as [number, number, number];
    const back = new Date(Date.UTC(y, m - 1, d));
    return back.getUTCFullYear() === y && back.getUTCMonth() === m - 1 && back.getUTCDate() === d;
  };

  it("returns nothing, or a real moment from 1900 up to 5 minutes ahead", () => {
    fc.assert(fc.property(fc.oneof(written, fc.string()), (raw) => {
      const out = normalizeWatchedAt(raw);
      if (out === undefined) return;
      const when = Date.parse(out);
      expect(Number.isFinite(when)).toBe(true);
      expect(when).toBeGreaterThanOrEqual(Date.UTC(1900, 0, 1));
      expect(when).toBeLessThanOrEqual(NOW + 5 * 60_000);
      expect(isRealDay(out)).toBe(true);
      expect([raw.trim(), `${raw.trim()}T12:00:00Z`]).toContain(out);
    }));
  });

  it("keeps any real moment in range, written with an offset", () => {
    fc.assert(fc.property(fc.date({ min: new Date(Date.UTC(1900, 0, 1)), max: new Date(NOW), noInvalidDate: true }), (d) => {
      const iso = d.toISOString();
      expect(normalizeWatchedAt(iso)).toBe(iso);
    }));
  });
});

describe("parseId", () => {
  it("accepts exactly the digit strings from 1 to INT32_MAX", () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: INT32_MAX }), fc.nat(3), fc.nat(2), (n, zeros, spaces) => {
      const padding = " ".repeat(spaces);
      expect(parseId(`${padding}${"0".repeat(zeros)}${n}${padding}`)).toBe(n);
    }));
  });

  it("refuses zero, anything above INT32_MAX, and anything that isn't only digits", () => {
    fc.assert(fc.property(
      fc.oneof(
        fc.constant("0"),
        fc.bigInt({ min: BigInt(INT32_MAX) + BigInt(1), max: BigInt(10) ** BigInt(15) }).map(String),
        fc.tuple(fc.integer({ min: 1, max: INT32_MAX }), fc.constantFrom("x", "e9", ".5", "-", "+", "_1", " 1")).map(([n, junk]) => `${n}${junk}`),
        fc.string().filter((s) => !/^\s*\d+\s*$/.test(s)),
      ),
      (raw) => { expect(parseId(raw)).toBeNull(); },
    ));
  });
});
