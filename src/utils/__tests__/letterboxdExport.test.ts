import { LETTERBOXD_CSV, letterboxdRows, toRating10 } from "../letterboxdExport";
import { buildCSVString } from "../export";
import { parseCSV } from "../csvParse";
import type { RatingsMap, WatchedEntry } from "../../types";

// letterboxd-export: data-backup spec, "Watched and rated movies export for Letterboxd".
const watched = (over: Partial<WatchedEntry>): WatchedEntry => ({
  id: 1, type: "movie", title: "Movie", posterPath: null, voteAverage: 0,
  watchedAt: "2026-03-14T12:00:00Z", watchedTz: "", releaseYear: null, ...over,
});

describe("toRating10", () => {
  it("rounds half steps up onto whole 1–10 and leaves no rating blank", () => {
    expect(toRating10(8.5)).toBe(9);
    expect(toRating10(7.5)).toBe(8);
    expect(toRating10(0.5)).toBe(1);
    expect(toRating10(10)).toBe(10);
    expect(toRating10(6)).toBe(6);
    expect(toRating10(undefined)).toBe("");
  });
});

describe("letterboxdRows", () => {
  it("joins a watched movie with its rating and review, on its logged day", () => {
    const ratings: RatingsMap = {
      "movie-550": { id: 550, type: "movie", title: "Fight Club", userRating: 8.5, review: "Rules, rules.", ratedAt: "2026-03-15T00:00:00Z" },
    };
    const rows = letterboxdRows(
      [watched({ id: 550, title: "Fight Club", releaseYear: 1999, watchedAt: "2026-03-14T10:00:00Z", watchedTz: "Asia/Kolkata" })],
      ratings,
    );
    expect(rows).toEqual([
      { tmdbID: 550, Title: "Fight Club", Year: 1999, WatchedDate: "2026-03-14", Rating10: 9, Review: "Rules, rules.", Rewatch: "" },
    ]);
  });

  it("takes the day in the zone the watch was logged in", () => {
    const [row] = letterboxdRows([watched({ watchedAt: "2026-03-15T03:30:00Z", watchedTz: "America/New_York" })], {});
    expect(row!.WatchedDate).toBe("2026-03-14");
  });

  it("adds rated movies that aren't watched, without a date, after the watched ones", () => {
    const ratings: RatingsMap = {
      "movie-2": { id: 2, type: "movie", title: "Rated only", userRating: 6, review: "", ratedAt: "2026-01-01T00:00:00Z" },
      "movie-1": { id: 1, type: "movie", title: "Movie", userRating: 7, review: "", ratedAt: "2026-01-02T00:00:00Z" },
    };
    const rows = letterboxdRows([watched({ id: 1 })], ratings);
    expect(rows.map((r) => [r.tmdbID, r.WatchedDate, r.Rating10])).toEqual([[1, "2026-03-14", 7], [2, "", 6]]);
  });

  it("adds a row per rewatch of a movie, on its own day, with the rating on the first only", () => {
    const ratings: RatingsMap = {
      "movie-1": { id: 1, type: "movie", title: "Movie", userRating: 8, review: "Good.", ratedAt: "2026-01-01T00:00:00Z" },
    };
    const again = { id: 5, mediaId: 1, mediaType: "movie" as const, runtimeMinutes: null, platform: null };
    const rows = letterboxdRows([watched({ id: 1 }), watched({ id: 2 })], ratings, [
      { ...again, watchedAt: "2026-05-01T23:30:00Z", watchedTz: "Asia/Tokyo" },
      { ...again, id: 6, mediaType: "tv", watchedAt: "2026-05-01T12:00:00Z", watchedTz: "" },
    ]);
    expect(rows.map((r) => [r.tmdbID, r.WatchedDate, r.Rating10, r.Review, r.Rewatch])).toEqual([
      [1, "2026-03-14", 8, "Good.", ""], [1, "2026-05-02", "", "", "true"], [2, "2026-03-14", "", "", ""],
    ]);
  });

  it("takes the earliest viewing as the first, also when it was logged as a rewatch", () => {
    const ratings: RatingsMap = {
      "movie-1": { id: 1, type: "movie", title: "Movie", userRating: 8, review: "Good.", ratedAt: "2026-01-01T00:00:00Z" },
    };
    const older = {
      id: 5, mediaId: 1, mediaType: "movie" as const, runtimeMinutes: null, platform: null,
      watchedAt: "2020-02-03T12:00:00Z", watchedTz: "",
    };
    const rows = letterboxdRows([watched({ id: 1 })], ratings, [older]);
    expect(rows.map((r) => [r.WatchedDate, r.Rating10, r.Review, r.Rewatch])).toEqual([
      ["2020-02-03", 8, "Good.", ""], ["2026-03-14", "", "", "true"],
    ]);
  });

  it("leaves series out, watched or rated", () => {
    const ratings: RatingsMap = {
      "tv-1396": { id: 1396, type: "tv", title: "Breaking Bad", userRating: 10, review: "", ratedAt: "2026-01-01T00:00:00Z" },
    };
    expect(letterboxdRows([watched({ id: 1396, type: "tv", title: "Breaking Bad" })], ratings)).toEqual([]);
  });

  it("leaves an unknown year blank", () => {
    expect(letterboxdRows([watched({ releaseYear: -1 })], {})[0]!.Year).toBe("");
  });

  it("writes a file a CSV reader reads back, with awkward reviews intact and no BOM", () => {
    const review = "Starts slow, then -\n\"wow\", truly";
    const ratings: RatingsMap = {
      "movie-1": { id: 1, type: "movie", title: "-Dash title", userRating: 8, review, ratedAt: "2026-01-01T00:00:00Z" },
    };
    const csv = buildCSVString(letterboxdRows([watched({ id: 1, title: "-Dash title" })], ratings) as unknown as Record<string, unknown>[], LETTERBOXD_CSV);
    expect(csv.startsWith("tmdbID,Title,Year,WatchedDate,Rating10,Review,Rewatch")).toBe(true);
    // No formula guard: Letterboxd would keep a leading ' as part of the text.
    expect(csv).not.toContain("'-");
    const [, row] = parseCSV(csv);
    expect(row).toEqual(["1", "-Dash title", "", "2026-03-14", "8", review, ""]);
  });
});
