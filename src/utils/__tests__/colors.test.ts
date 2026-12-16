import { AVATAR_COLORS, avatarColor, ratingColor } from "../colors";
import { AVATAR_INITIALS_TEXT, ON_SCORE_TEXT, RATING_BAD, RATING_WARN, WATCHED_GREEN } from "../../constants/ui";
import { contrast, TEXT_AA } from "../../testUtils/contrast";

describe("ratingColor", () => {
  it.each([
    [8, WATCHED_GREEN],
    [7.9, RATING_WARN],
    [5, RATING_WARN],
    [4.9, RATING_BAD],
  ])("maps %p to %p", (vote, expected) => {
    expect(ratingColor(vote)).toBe(expected);
  });

  // Backlog 89: antd's own white tag text measured 1.9 to 3.3:1 here.
  it.each([8, 5, 4.9])("score text is at least 4.5:1 on the fill for %p", (vote) => {
    expect(contrast(ON_SCORE_TEXT, ratingColor(vote))).toBeGreaterThanOrEqual(TEXT_AA);
  });
});

describe("avatarColor", () => {
  it("returns the same color for the same username", () => {
    expect(avatarColor("alice")).toBe(avatarColor("alice"));
  });

  it("always returns a palette color, including for an empty name", () => {
    for (const name of ["", "a", "bob", "a-very-long-username-with-digits-123"]) {
      expect(AVATAR_COLORS).toContain(avatarColor(name));
    }
  });

  it.each(AVATAR_COLORS.map((c) => [c]))("white initials are at least 4.5:1 on %s", (fill) => {
    expect(contrast(AVATAR_INITIALS_TEXT, fill)).toBeGreaterThanOrEqual(TEXT_AA);
  });
});
