import { prefillRuntime, type RuntimeSource } from "../watchRuntime";
import type { MediaType } from "../../types";

// The same cases as RUNTIME_CASES in backend/userdata/tests/test_shared_title_metadata.py
// (undefined here is 0 there): the two rules must not drift apart.
const RUNTIME_CASES: [MediaType, unknown, number | undefined][] = [
  ["movie", { runtime: 139 }, 139],
  ["movie", { runtime: 99.5 }, 100],
  ["movie", { runtime: 0 }, undefined],
  ["movie", { runtime: null }, undefined],
  ["movie", { runtime: -5 }, undefined],
  ["movie", { runtime: "139" }, undefined],
  ["movie", { runtime: true }, undefined],
  ["movie", {}, undefined],
  ["tv", { number_of_episodes: 62, episode_run_time: [47, 58] }, 2914],
  ["tv", { number_of_episodes: 10, episode_run_time: [], last_episode_to_air: { runtime: 50 } }, 500],
  ["tv", { number_of_episodes: 10, episode_run_time: null, last_episode_to_air: { runtime: 50 } }, 500],
  ["tv", { number_of_episodes: 10, episode_run_time: [0], last_episode_to_air: { runtime: 50 } }, 500],
  ["tv", { number_of_episodes: 10, episode_run_time: "45" }, undefined],
  ["tv", { number_of_episodes: 10, episode_run_time: [], last_episode_to_air: null }, undefined],
  ["tv", { number_of_episodes: 10, last_episode_to_air: { runtime: null } }, undefined],
  ["tv", { number_of_episodes: 0, episode_run_time: [45] }, undefined],
  ["tv", { number_of_episodes: "10", episode_run_time: [45] }, undefined],
];

describe("prefillRuntime", () => {
  it.each(RUNTIME_CASES)("%s %j gives %s, as on the server", (mediaType, details, minutes) => {
    expect(prefillRuntime(mediaType, details as RuntimeSource)).toBe(minutes);
  });

  it("leaves it blank without details, or for a runtime JSON can't hold", () => {
    expect(prefillRuntime("movie", null)).toBeUndefined();
    expect(prefillRuntime("movie", { runtime: Number.NaN })).toBeUndefined();
  });
});
