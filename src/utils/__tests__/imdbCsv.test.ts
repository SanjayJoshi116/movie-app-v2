import { imdbTitles, readImdbCsv, watchedOn, type ImdbFile } from "../imdbCsv";

// imdb-import: reading an IMDb export. Column names are the expected ones.

const RATINGS = "Const,Your Rating,Date Rated,Title,Title Type,Year";
const read = (text: string): ImdbFile => {
  const result = readImdbCsv(text);
  if ("error" in result) throw new Error(result.error);
  return result.file;
};
const titles = (rows: string[], kind: "ratings" | "watchlist" = "ratings", header = RATINGS) =>
  imdbTitles(read([header, ...rows].join("\n")), kind);

describe("readImdbCsv", () => {
  it("finds the columns in any order", () => {
    expect(titles(["Movie,Fight Club,2019-05-04,9,tt0137523"], "ratings", "Title Type,Title,Date Rated,Your Rating,Const").titles)
      .toEqual([{ imdbId: "tt0137523", name: "Fight Club", type: "movie", rating: 9, day: "2019-05-04" }]);
  });

  it.each([
    ["Name,Year\nCrash,2004", /no "Const" column/],
    ["", /empty/],
    [RATINGS, /no titles/],
  ])("refuses %j", (text, message) => {
    expect(readImdbCsv(text)).toEqual({ error: expect.stringMatching(message) });
  });

  it.each([
    [RATINGS, "ratings", true],
    ["Position,Const,Created,Title,Title Type", "watchlist", false],
    // A watchlist export can carry the user's ratings too.
    ["Position,Const,Created,Title,Title Type,Your Rating,Date Rated", "watchlist", true],
  ])("guesses from %s", (header, guess, hasRatings) => {
    expect(read(`${header}\ntt0137523,,,,,,`)).toMatchObject({ guess, hasRatings });
  });
});

describe("imdbTitles", () => {
  it.each([
    ["Movie", "movie"], ["TV Movie", "movie"], ["TV Special", "movie"], ["Short", "movie"], ["", "movie"],
    ["TV Series", "tv"], ["TV Mini Series", "tv"], ["tvMiniSeries", "tv"],
  ])("takes %j as a %s", (titleType, type) => {
    expect(titles([`tt0137523,9,2019-05-04,T,${titleType},1999`]).titles[0]).toMatchObject({ type });
  });

  it("leaves rows out with a reason", () => {
    const { titles: kept, leftOut } = titles([
      "tt0137523,9,2019-05-04,Fight Club,Movie,1999",
      "tt2301451,10,2019-05-04,Ozymandias,TV Episode,2013",
      "tt0000001,8,2019-05-04,A game,Video Game,2013",
      "tt0000002,8,2019-05-04,A podcast,Podcast Series,2013",
      "tt0000003,8,2019-05-04,Its episode,Podcast Episode,2013",
      "tt0137523,4,2020-05-04,Fight Club,Movie,1999",
      "nm0000093,8,2019-05-04,A person,Movie,1999",
      "tt0000004,,2019-05-04,Unrated,Movie,1999",
      "tt0000005,11,2019-05-04,Off the scale,Movie,1999",
    ]);
    expect(kept.map((t) => [t.imdbId, t.rating])).toEqual([["tt0137523", 9]]);
    expect(leftOut).toEqual({ episode: 1, game: 1, podcast: 2, duplicate: 1, noId: 1, noRating: 2 });
  });

  it("drops a day that isn't real or hasn't come, for that row only", () => {
    const { titles: kept } = titles([
      "tt0000001,8,2019-02-30,A,Movie,", "tt0000002,8,2999-01-01,B,Movie,", "tt0000003,8,May 4 2019,C,Movie,",
      "tt0000004,8,2019-05-04,D,Movie,",
    ]);
    expect(kept.map((t) => t.day)).toEqual([undefined, undefined, undefined, "2019-05-04"]);
  });

  it("reads a watchlist's own day and ignores its ratings", () => {
    const { titles: kept } = titles(
      ["1,tt0137523,2020-01-02,Fight Club,Movie,9,2019-05-04"], "watchlist",
      "Position,Const,Created,Title,Title Type,Your Rating,Date Rated",
    );
    expect(kept).toEqual([{ imdbId: "tt0137523", name: "Fight Club", type: "movie", day: "2020-01-02" }]);
  });
});

describe("watchedOn", () => {
  afterEach(() => { jest.restoreAllMocks(); });

  it("is noon UTC, or midnight on a day whose noon is still ahead", () => {
    jest.spyOn(Date, "now").mockReturnValue(Date.UTC(2026, 11, 16, 8));
    expect(watchedOn("2019-05-04")).toBe("2019-05-04T12:00:00Z");
    expect(watchedOn("2026-12-16")).toBe("2026-12-16T00:00:00Z");
    expect(watchedOn("2026-12-17")).toBeUndefined();
  });
});
