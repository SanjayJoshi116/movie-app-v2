import { findDestination, pickFindResult } from "../findAnswer";

// What an IMDb id stands for on TMDB (paste-link, imdb-import).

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
