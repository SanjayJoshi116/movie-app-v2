import type { WatchlistFactDTO } from "../../types/domain";
import { genreNames, judge, lengthLabel, type TonightFilters } from "../tonightFilters";

const fact = (overrides: Partial<WatchlistFactDTO> = {}): WatchlistFactDTO =>
  ({ id: 1, type: "movie", minutes: 100, genres: [18], services: [8], gone: false, ...overrides });
const filters = (overrides: Partial<TonightFilters> = {}): TonightFilters =>
  ({ length: "any", genre: "", services: null, ...overrides });

it("rules out a title TMDB doesn't know whenever a filter is on", () => {
  const gone = fact({ minutes: null, genres: [], services: null, gone: true });
  expect(judge(gone, filters({ length: "120" }))).toBe("fail");
  expect(judge(gone, filters({ genre: "Drama" }))).toBe("fail");
  expect(judge(gone, filters({ services: new Set([8]) }))).toBe("fail");
  expect(judge(gone, filters())).toBe("pass");
});

it("judges the length, the limit included", () => {
  expect(judge(fact(), filters({ length: "100" }))).toBe("pass");
  expect(judge(fact({ minutes: 101 }), filters({ length: "100" }))).toBe("fail");
  expect(judge(fact({ minutes: null }), filters({ length: "120" }))).toBe("unknown");
});

it("judges a show by one episode", () => {
  expect(judge(fact({ type: "tv", minutes: 40 }), filters({ length: "45" }))).toBe("pass");
  expect(lengthLabel(fact({ type: "tv", minutes: 40 }))).toBe("About 40 min an episode");
  expect(lengthLabel(fact())).toBe("100 min");
  expect(lengthLabel(fact({ minutes: null }))).toBeNull();
  expect(lengthLabel(undefined)).toBeNull();
});

it("a genre matches movies and shows by name, each by its own ids", () => {
  expect(judge(fact({ genres: [16] }), filters({ genre: "Animation" }))).toBe("pass");
  expect(judge(fact({ type: "tv", genres: [16] }), filters({ genre: "Animation" }))).toBe("pass");
  // 28 is Action for movies and nothing for shows.
  expect(genreNames(fact({ genres: [28] }))).toEqual(["Action"]);
  expect(genreNames(fact({ type: "tv", genres: [28] }))).toEqual([]);
  expect(judge(fact({ genres: [35] }), filters({ genre: "Drama" }))).toBe("fail");
  expect(judge(fact({ genres: [] }), filters({ genre: "Drama" }))).toBe("unknown");
});

it("on my services: on one of them, on none, or not known", () => {
  const services = new Set([8, 9]);
  expect(judge(fact(), filters({ services }))).toBe("pass");
  expect(judge(fact({ services: [] }), filters({ services }))).toBe("fail");
  expect(judge(fact({ services: [2] }), filters({ services }))).toBe("fail");
  expect(judge(fact({ services: null }), filters({ services }))).toBe("unknown");
});

it("a title not looked up is unknown; one ruled out by what is known is not", () => {
  expect(judge(undefined, filters({ length: "45" }))).toBe("unknown");
  expect(judge(undefined, filters())).toBe("pass");
  expect(judge(fact({ minutes: 180, genres: [] }), filters({ length: "45", genre: "Drama" }))).toBe("fail");
});
