import { findDestination, parseTitleLink, pickFindResult } from "../titleLink";

describe("parseTitleLink (paste-link)", () => {
  it.each([
    ["https://www.themoviedb.org/movie/550-fight-club?language=de", "/movie/550"],
    ["https://themoviedb.org/movie/550", "/movie/550"],
    ["http://m.themoviedb.org/movie/550/cast", "/movie/550"],
    ["HTTPS://WWW.THEMOVIEDB.ORG/movie/550", "/movie/550"],
    ["www.themoviedb.org/tv/1396-breaking-bad", "/tv/1396"],
    ["https://www.themoviedb.org/tv/1396-breaking-bad/season/2", "/tv/1396?season=2"],
    ["https://www.themoviedb.org/tv/1396-breaking-bad/season/0", "/tv/1396?season=0"],
    ["https://www.themoviedb.org/tv/1396/season/5/episode/14", "/tv/1396?season=5"],
    ["https://www.themoviedb.org/tv/1396/season/x", "/tv/1396"],
    ["https://www.themoviedb.org/person/287-brad-pitt", "/person/287"],
    ["https://www.themoviedb.org/collection/10-star-wars-collection", "/collection/10"],
    ["Watch this! https://www.themoviedb.org/movie/550", "/movie/550"],
    ["Seen it (https://www.themoviedb.org/movie/550)? So good.", "/movie/550"],
  ])("opens a TMDB page: %s", (text, path) => {
    expect(parseTitleLink(text)).toEqual({ kind: "page", path });
  });

  it.each([
    ["https://m.imdb.com/title/tt0137523/?ref_=nv_sr_1", "tt0137523"],
    ["https://www.imdb.com/de/title/tt0137523/", "tt0137523"],
    ["https://www.imdb.com/pt-br/title/tt0137523/", "tt0137523"],
    ["imdb.com/title/tt15398776", "tt15398776"],
    ["https://www.imdb.com/name/nm0000093/", "nm0000093"],
    ["Fight Club https://www.imdb.com/title/tt0137523/.", "tt0137523"],
    ["tt0137523", "tt0137523"],
    [" Tt0137523 ", "tt0137523"],
  ])("reads an IMDb id: %s", (text, id) => {
    expect(parseTitleLink(text)).toEqual({ kind: "imdb", id });
  });

  it.each([
    ["https://letterboxd.com/film/the-thing-1982/", "the thing", "movies"],
    ["https://letterboxd.com/film/parasite/reviews/", "parasite", "movies"],
    ["https://letterboxd.com/someone/film/the-thing-1982/", "the thing", "movies"],
    ["https://letterboxd.com/film/1917/", "1917", "movies"],
    ["https://www.justwatch.com/us/tv-show/severance", "severance", "tv"],
    ["https://www.justwatch.com/us/tv-show/severance/season-1", "severance", "tv"],
    ["https://www.justwatch.com/us/movie/heat-1995", "heat", "movies"],
    ["https://www.justwatch.com/de/Serie/dark", "dark", "tv"],
    ["https://www.justwatch.com/br/filme/cidade-de-deus", "cidade de deus", "movies"],
    ["https://www.justwatch.com/fr/film/am%C3%A9lie", "amélie", "movies"],
    ["https://letterboxd.com/film/100%-wolf/", "100% wolf", "movies"],
  ])("searches a slug's words: %s", (text, query, tab) => {
    expect(parseTitleLink(text)).toEqual({ kind: "search", query, tab });
  });

  it.each([
    // Other sites and lookalikes
    "https://example.com/movie/550",
    "https://imdb.com.example.com/title/tt0137523",
    "https://notimdb.com/title/tt0137523",
    "https://www.imdb.com@example.com/title/tt0137523",
    "https://www.themoviedb.org:8443/movie/550",
    "ftp://www.imdb.com/title/tt0137523",
    // Pages that aren't a title or a person
    "https://www.themoviedb.org/",
    "https://www.themoviedb.org/movie",
    "https://www.themoviedb.org/company/41077",
    "https://www.imdb.com/chart/top/",
    "https://www.imdb.com/title/nm0000093/",
    "https://letterboxd.com/films/popular/",
    "https://letterboxd.com/film/",
    "https://www.justwatch.com/us",
    "https://www.justwatch.com/us/provider/netflix",
    // Ids out of range or malformed
    "https://www.themoviedb.org/movie/0",
    "https://www.themoviedb.org/movie/2147483648",
    "https://www.themoviedb.org/movie/550abc",
    "https://www.themoviedb.org/movie/..%2F..%2Fwatchlist",
    "https://www.imdb.com/title/tt12/",
    // Plain text
    "",
    "fight club",
    "face/off",
    "tt0137523 fight club",
    "https://",
  ])("leaves other text alone: %s", (text) => {
    expect(parseTitleLink(text)).toBeNull();
  });
});

describe("findDestination", () => {
  const empty = { movie_results: [], tv_results: [], person_results: [], tv_episode_results: [], tv_season_results: [] };

  it.each([
    [{ movie_results: [{ id: 550 }] }, "/movie/550"],
    [{ tv_results: [{ id: 1396 }] }, "/tv/1396"],
    [{ person_results: [{ id: 287 }] }, "/person/287"],
    [{ tv_episode_results: [{ id: 9, show_id: 1396, season_number: 3 }] }, "/tv/1396?season=3"],
    [{ tv_episode_results: [{ id: 9, show_id: 1396 }] }, "/tv/1396"],
    [{ tv_season_results: [{ id: 9, show_id: 1396, season_number: 2 }] }, "/tv/1396?season=2"],
  ])("%j", (answer, path) => {
    expect(findDestination({ ...empty, ...answer })).toBe(path);
  });

  it.each([
    [empty], [null], ["x"], [{}],
    [{ movie_results: null, tv_results: {}, person_results: [null] }],
    [{ movie_results: [{ id: "550" }] }],
    [{ movie_results: [{ id: 0 }] }],
    [{ tv_episode_results: [{ id: 9, season_number: 3 }] }],
  ])("is null for %j", (answer) => {
    expect(findDestination(answer)).toBeNull();
  });
});

describe("pickFindResult", () => {
  const empty = { movie_results: [], tv_results: [], person_results: [], tv_episode_results: [], tv_season_results: [] };
  const movie = { id: 550, title: "Fight Club", poster_path: "/fc.jpg", vote_average: 8.4 };
  const show = { id: 99, name: "Fight Club Show", poster_path: null, vote_average: 6 };
  const fightClub = { mediaId: 550, mediaType: "movie", title: "Fight Club", posterPath: "/fc.jpg", voteAverage: 8.4 };

  it("takes the list of the row's type when both are filled", () => {
    const answer = { ...empty, movie_results: [movie], tv_results: [show] };
    expect(pickFindResult(answer, "movie")).toEqual(fightClub);
    expect(pickFindResult(answer, "tv")).toEqual({ mediaId: 99, mediaType: "tv", title: "Fight Club Show", posterPath: null, voteAverage: 6 });
  });

  it("takes the other list when it alone has one result", () => {
    expect(pickFindResult({ ...empty, movie_results: [movie] }, "tv")).toEqual(fightClub);
    expect(pickFindResult({ ...empty, tv_results: [show, { ...show, id: 100 }] }, "movie")).toBeNull();
  });

  it.each([
    [{ ...empty, tv_episode_results: [{ id: 9, show_id: 1396 }] }],
    [empty], [null], ["x"], [{}],
    [{ movie_results: null, tv_results: {} }],
    [{ movie_results: [null, { id: "550" }, { id: 0 }] }],
  ])("is null for %j", (answer) => {
    expect(pickFindResult(answer, "movie")).toBeNull();
  });

  it("keeps a malformed poster or score out", () => {
    expect(pickFindResult({ movie_results: [{ id: 550, title: 7, poster_path: "fc.jpg", vote_average: 11 }] }, "movie"))
      .toEqual({ mediaId: 550, mediaType: "movie", title: "", posterPath: null });
  });
});
