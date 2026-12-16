import { formatUserScore, scoreGap, scoreGapText } from "../userScore";

it("formats whole scores bare and halves with one decimal", () => {
  expect(formatUserScore(8)).toBe("8");
  expect(formatUserScore(7.5)).toBe("7.5");
});

describe("scoreGapText (rating-gap)", () => {
  it.each([
    [9, 6.8, "2.2 above TMDB's 6.8"],
    [5, 6.8, "1.8 below TMDB's 6.8"],
    [7.5, 7.249, "0.3 above TMDB's 7.2"],
    [8, 8.04, "Same as TMDB's 8.0"],
    [8, 7, "1.0 above TMDB's 7.0"],
  ])("%d against %d", (mine, tmdb, text) => {
    expect(scoreGapText(mine, tmdb, 100)).toBe(text);
  });

  it.each([
    ["no votes", 7, 0],
    ["no score", 0, 10],
    ["missing", undefined, undefined],
    ["malformed", "7.1", 100],
    ["not a number", NaN, 100],
  ])("is null with %s", (_name, score, votes) => {
    expect(scoreGap(8, score, votes)).toBeNull();
    expect(scoreGapText(8, score, votes)).toBeNull();
  });
});
