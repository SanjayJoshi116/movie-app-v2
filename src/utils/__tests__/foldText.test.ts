import { foldText, matchesQuery } from "../foldText";

// accent-insensitive-search: library-filters spec, "Library search ignores accents".
describe("foldText", () => {
  it.each([
    ["Amélie", "amelie"],
    ["Pokémon", "pokemon"],
    ["Björk", "bjork"],
    ["Søstrene", "sostrene"],
    ["Straße", "strasse"],
    ["Łódź", "lodz"],
    ["Æon Flux", "aeon flux"],
    ["Đorđe", "dorde"],
    ["The Matrix", "the matrix"],
  ])("folds %s to %s", (input, expected) => {
    expect(foldText(input)).toBe(expected);
  });

  it("returns the same answer from its cache", () => {
    expect(foldText("Amélie")).toBe(foldText("Amélie"));
  });
});

describe("matchesQuery", () => {
  it("matches with or without accents on either side", () => {
    expect(matchesQuery("Amélie", "amelie")).toBe(true);
    expect(matchesQuery("Amelie", "Amélie")).toBe(true);
    expect(matchesQuery("Pokémon: The First Movie", "Pokémon")).toBe(true);
  });

  it("doesn't match a different word", () => {
    expect(matchesQuery("Amélie", "amelia")).toBe(false);
  });

  it("ignores the query's surrounding whitespace, and an empty query matches", () => {
    expect(matchesQuery("The Matrix", "  matrix ")).toBe(true);
    expect(matchesQuery("Anything", "   ")).toBe(true);
  });
});
