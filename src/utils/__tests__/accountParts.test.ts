import * as api from "../../api/userApi";
import { AccountPartsError, isAccountPartLabel, readAccountParts } from "../accountParts";

// What a backup and a restore's comparison read beyond the library contexts.

jest.mock("../../api/userApi", () => ({
  __esModule: true,
  getFollowedPeople: jest.fn(), getAllEpisodeProgress: jest.fn(), getMutedTitles: jest.fn(),
  getDismissedRecommendations: jest.fn(), getFollowedCompanies: jest.fn(), getMyServices: jest.fn(),
  getHiddenSuggestions: jest.fn(), getRewatches: jest.fn(),
}));
const mocked = api as unknown as Record<string, jest.Mock>;

beforeEach(() => {
  Object.keys(mocked).filter((k) => k.startsWith("get")).forEach((k) => mocked[k]?.mockResolvedValue([k]));
  mocked.getMyServices?.mockResolvedValue({ data: ["getMyServices"] });
});

it("gives each part under its backup name", async () => {
  expect(await readAccountParts()).toEqual({
    followed: ["getFollowedPeople"], episodeProgress: ["getAllEpisodeProgress"], muted: ["getMutedTitles"],
    dismissed: ["getDismissedRecommendations"], followedStudios: ["getFollowedCompanies"], services: ["getMyServices"],
    hiddenPeople: ["getHiddenSuggestions"], rewatches: ["getRewatches"],
  });
});

it("names every part that failed, and gives nothing", async () => {
  mocked.getMyServices?.mockRejectedValue(new Error("down"));
  mocked.getRewatches?.mockRejectedValue(new Error("down"));
  const err = await readAccountParts().catch((e: unknown) => e);
  expect(err).toBeInstanceOf(AccountPartsError);
  expect((err as AccountPartsError).labels).toEqual(["streaming services", "rewatches"]);
  expect(isAccountPartLabel("rewatches")).toBe(true);
  expect(isAccountPartLabel("ratings")).toBe(false);
});
