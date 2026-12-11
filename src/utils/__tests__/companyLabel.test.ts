import { companyLabel } from "../companyLabel";
import { notificationPath, releaseFrom, releaseSource } from "../notificationItem";

it("names a studio, or falls back to its id", () => {
  expect(companyLabel(" A24 ", 41077)).toBe("A24");
  expect(companyLabel("", 41077)).toBe("Studio #41077");
  expect(companyLabel(null, 5)).toBe("Studio #5");
});

it("says who a bell release is from", () => {
  expect(releaseSource({ personName: "Greta Gerwig" })).toBe("New from Greta Gerwig");
  expect(releaseSource({ personName: "", studioName: "A24" })).toBe("From A24");
  expect(releaseSource({ personName: "", studioName: "" })).toBe("From a studio you follow");
});

it("names the source alone, for Home's note", () => {
  expect(releaseFrom({ personName: "Greta Gerwig" })).toBe("Greta Gerwig");
  expect(releaseFrom({ personName: "", studioName: "A24" })).toBe("A24");
});

it("opens movies, shows, and show news on its season", () => {
  expect(notificationPath({ kind: "release", type: "movie", id: 1 })).toBe("/movie/1");
  expect(notificationPath({ kind: "release", type: "tv", id: 2 })).toBe("/tv/2");
  expect(notificationPath({ kind: "season", type: "tv", id: 3, season: 4 })).toBe("/tv/3?season=4");
});
