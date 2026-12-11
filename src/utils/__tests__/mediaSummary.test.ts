import type { TMDBMovieSummary, TMDBTVSummary } from "../../types";
import { toMediaSummary, yearOf } from "../mediaSummary";

const common = {
  backdrop_path: null, overview: "", vote_count: 10, genre_ids: [18],
  original_language: "en", popularity: 1,
};

const MOVIE = { ...common, id: 550, title: "Fight Club", poster_path: "/fc.jpg", vote_average: 8.4, release_date: "1999-10-15" } satisfies TMDBMovieSummary;
const SHOW = { ...common, id: 1396, name: "Breaking Bad", poster_path: null, vote_average: 8.9, first_air_date: "2008-01-20" } satisfies TMDBTVSummary;

it("maps a movie's title", () => {
  expect(toMediaSummary(MOVIE, "movie")).toEqual({
    id: 550, type: "movie", title: "Fight Club", posterPath: "/fc.jpg", voteAverage: 8.4, year: "1999",
  });
});

it("maps a TV show's name and keeps a null poster", () => {
  expect(toMediaSummary(SHOW, "tv")).toEqual({
    id: 1396, type: "tv", title: "Breaking Bad", posterPath: null, voteAverage: 8.9, year: "2008",
  });
});

// card-year-and-score: the year as TMDB writes it, whatever the device's zone.
describe("yearOf", () => {
  it("takes the year of a full date, New Year's Day included", () => {
    expect(yearOf("2021-10-22")).toBe("2021");
    expect(yearOf("2024-01-01")).toBe("2024");
  });

  it.each([["", "blank"], [undefined, "missing"], [null, "null"], ["soon", "malformed"], ["21-10-22", "short year"], [2021, "a number"]])(
    "gives null for %p (%s)", (date: unknown, _case: string) => {
      expect(yearOf(date)).toBeNull();
    });
});
