import fc from "fast-check";
import { buildBackupZip, readBackupZip } from "../backup";
import { buildCSVString } from "../export";
import { byPosition, cutChars, normalizeWatchedAt, parseCSV, parseId, parseNote, parsePosition } from "../csvParse";
import { INT32_MAX, NOTE_MAX_LENGTH } from "../../constants/limits";
import { imdbTitles, readImdbCsv } from "../imdbCsv";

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

describe("parseNote", () => {
  // item-notes: a note the server would refuse is dropped, never cut or sent.
  it("returns nothing, or a trimmed non-blank note within the limit", () => {
    fc.assert(fc.property(fc.oneof(cell, fc.string({ unit: "grapheme", maxLength: NOTE_MAX_LENGTH + 20 })), (raw) => {
      const note = parseNote(raw);
      if (note === undefined) return true;
      return note !== "" && note === note.trim() && [...note].length <= NOTE_MAX_LENGTH;
    }));
  });

  it("keeps any trimmed note within the limit unchanged", () => {
    fc.assert(fc.property(fc.string({ unit: "grapheme", minLength: 1, maxLength: 60 }), (s) => {
      const note = s.trim();
      fc.pre(note !== "" && [...note].length <= NOTE_MAX_LENGTH);
      expect(parseNote(`  ${note}  `)).toBe(note);
    }));
  });
});

describe("parsePosition and byPosition", () => {
  // ranked-lists: a bad rank is dropped for its row only, and no row is lost.
  it("returns nothing, or a whole number from 1 up", () => {
    fc.assert(fc.property(fc.oneof(cell, fc.integer().map(String), fc.double().map(String)), (raw) => {
      const position = parsePosition(raw);
      return position === undefined || (Number.isInteger(position) && position >= 1 && position <= INT32_MAX);
    }));
  });

  it("orders by rank, unranked last, ties as given, keeping every row", () => {
    const rows = fc.array(fc.option(fc.integer({ min: 1, max: 5 }), { nil: undefined }))
      .map((ranks) => ranks.map((position, at) => ({ at, position })));
    fc.assert(fc.property(rows, (given) => {
      const out = byPosition(given);
      expect([...out].sort((a, b) => a.at - b.at)).toEqual(given);
      for (let i = 1; i < out.length; i += 1) {
        const [a, b] = [out[i - 1]!, out[i]!];
        const [ra, rb] = [a.position ?? Infinity, b.position ?? Infinity];
        expect(ra < rb || (ra === rb && a.at < b.at)).toBe(true);
      }
    }));
  });
});

describe("IMDb export", () => {
  const NOW = Date.UTC(2026, 11, 16, 9, 30);
  beforeEach(() => { jest.spyOn(Date, "now").mockReturnValue(NOW); });
  afterEach(() => { jest.restoreAllMocks(); });

  // The id cell is never blank, so parseCSV keeps every generated row.
  const id = fc.oneof(
    fc.integer({ min: 0, max: 99_999_999 }).map((n) => `tt${String(n).padStart(7, "0")}`),
    fc.string({ minLength: 1 }).filter((s) => s.trim() !== ""),
    fc.constantFrom("nm0000093", "TT0137523", "tt123", "=tt0137523"),
  );
  const row = fc.record({
    id,
    rating: fc.oneof(cell, fc.integer({ min: -2, max: 12 }).map(String), fc.constantFrom("7.5", "1e1", " 8 ")),
    rated: fc.oneof(cell, fc.constantFrom("2019-05-04", "2019-02-30", "2999-01-01", "2026-12-16", "2026-12-17", "04/05/2019")),
    title: cell,
    type: fc.oneof(cell, fc.constantFrom("Movie", "TV Series", "TV Mini Series", "TV Episode", "Video Game", "Podcast Series", "Short")),
  });

  /** A YYYY-MM-DD day that exists on the calendar and has begun (UTC). */
  const isRealPastDay = (day: string): boolean => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
    if (!m) return false;
    const [y, mo, d] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])];
    const at = new Date(Date.UTC(y, mo, d));
    return at.getUTCFullYear() === y && at.getUTCMonth() === mo && at.getUTCDate() === d && at.getTime() <= NOW;
  };

  it("keeps or leaves out every row, and keeps only values the server accepts", () => {
    fc.assert(fc.property(fc.array(row, { minLength: 1, maxLength: 8 }), fc.constantFrom("ratings" as const, "watchlist" as const), (rows, kind) => {
      const csv = buildCSVString(rows.map((r) => ({
        Const: r.id, "Your Rating": r.rating, "Date Rated": r.rated, Created: r.rated, Title: r.title, "Title Type": r.type,
      })));
      const read = readImdbCsv(csv);
      if ("error" in read) throw new Error(read.error);
      const { titles, leftOut } = imdbTitles(read.file, kind);
      const left = Object.values(leftOut).reduce((sum, n) => sum + (n ?? 0), 0);
      expect(titles.length + left).toBe(read.file.rows.length);
      expect(read.file.rows.length).toBe(rows.length);
      for (const t of titles) {
        expect(t.imdbId).toMatch(/^tt\d{7,10}$/);
        expect(["movie", "tv"]).toContain(t.type);
        const ratingOk = kind === "ratings"
          ? Number.isInteger(t.rating) && t.rating! >= 1 && t.rating! <= 10
          : t.rating === undefined;
        expect(ratingOk).toBe(true);
        expect(t.day === undefined || isRealPastDay(t.day)).toBe(true);
      }
      expect(new Set(titles.map((t) => t.imdbId)).size).toBe(titles.length);
    }));
  });
});

// rewatches: the server refuses a whole batch for one bad value, so every row kept must be one it accepts.
describe("rewatches.csv", () => {
  it("keeps only rows with a title and a time, and only values within bounds", async () => {
    const row = fc.record({
      tmdb_id: fc.oneof(cell, fc.integer({ min: -2, max: INT32_MAX }).map(String)),
      type: fc.oneof(cell, fc.constantFrom("movie", "tv")),
      watched_at: fc.oneof(cell, fc.constantFrom("2024-01-01", "2024-02-31", "2024-01-01T12:00:00Z", "1850-01-01", "2999-01-01")),
      watched_tz: fc.oneof(cell, fc.constantFrom("Asia/Tokyo", "x".repeat(65))),
      runtime_minutes: fc.oneof(cell, fc.integer({ min: -5, max: 400 }).map(String), fc.constantFrom("2147483648", "1e3")),
      platform: fc.oneof(cell, fc.constantFrom("y".repeat(100), "y".repeat(101))),
    });
    await fc.assert(fc.asyncProperty(fc.array(row, { minLength: 1, maxLength: 6 }), async (rows) => {
      const zip = buildBackupZip([], [], [], []);
      zip.file("rewatches.csv", buildCSVString(rows));
      for (const r of (await readBackupZip(zip)).rewatches) {
        expect(Number.isInteger(r.mediaId) && r.mediaId >= 1 && r.mediaId <= INT32_MAX).toBe(true);
        expect(["movie", "tv"]).toContain(r.mediaType);
        const at = Date.parse(r.watchedAt);
        expect(at >= Date.UTC(1900, 0, 1) && at <= Date.now() + 5 * 60_000).toBe(true);
        expect(Array.from(r.watchedTz ?? "").length).toBeLessThanOrEqual(64);
        expect(Array.from(r.platform ?? "").length).toBeLessThanOrEqual(100);
        const minutes = r.runtimeMinutes ?? 0;
        expect(Number.isInteger(minutes) && minutes >= 0 && minutes <= INT32_MAX).toBe(true);
      }
    }), { numRuns: 60 });
  });
});
