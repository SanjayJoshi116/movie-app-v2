import { isFinalEpisode } from "../finishShow";

const ended = (season: number | null, episode: number | null, status = "Ended") => ({
  status,
  last_episode_to_air: { season_number: season, episode_number: episode },
});

describe("isFinalEpisode", () => {
  it("matches the last aired episode of an ended or canceled show", () => {
    expect(isFinalEpisode({ season: 5, episode: 16 }, ended(5, 16))).toBe(true);
    expect(isFinalEpisode({ season: 2, episode: 10 }, ended(2, 10, "Canceled"))).toBe(true);
  });

  it("never matches a show still airing or not yet out", () => {
    for (const status of ["Returning Series", "In Production", "Planned", "Pilot", ""]) {
      expect(isFinalEpisode({ season: 5, episode: 16 }, ended(5, 16, status))).toBe(false);
    }
  });

  it("needs the episode numbers", () => {
    expect(isFinalEpisode({ season: 5, episode: 16 }, { status: "Ended" })).toBe(false);
    expect(isFinalEpisode({ season: 5, episode: 16 }, { status: "Ended", last_episode_to_air: null })).toBe(false);
    expect(isFinalEpisode({ season: 5, episode: 16 }, ended(5, null))).toBe(false);
    expect(isFinalEpisode({ season: 5, episode: 16 }, ended(null, 16))).toBe(false);
  });

  it("needs progress at exactly that episode", () => {
    expect(isFinalEpisode({ season: 5, episode: 15 }, ended(5, 16))).toBe(false);
    expect(isFinalEpisode({ season: 4, episode: 16 }, ended(5, 16))).toBe(false);
    expect(isFinalEpisode(null, ended(5, 16))).toBe(false);
    expect(isFinalEpisode({ season: 5, episode: 16 }, null)).toBe(false);
  });

  it("a special never matches a regular final episode", () => {
    expect(isFinalEpisode({ season: 0, episode: 16 }, ended(5, 16))).toBe(false);
  });
});
