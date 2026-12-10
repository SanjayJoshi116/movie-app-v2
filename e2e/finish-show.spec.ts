import { test, expect, mockAuthedBase, mockLibrarySnapshot, tvDetail } from "./fixtures";
import type { EpisodeProgressData } from "../src/api/userApi";

// finish-show-prompt: a TV page whose saved progress is an ended show's final
// episode offers Mark as watched, through the Mark as Watched dialog.

test("progress at an ended show's final episode offers Mark as watched", async ({ page }) => {
  await mockAuthedBase(page);
  await mockLibrarySnapshot(page);
  await page.route("**/api/episode-progress/**", (route) =>
    route.fulfill({ json: { showId: 200, season: 2, episode: 10 } satisfies EpisodeProgressData }));
  await page.route("**/api/tmdb/tv/200**", (route) => route.fulfill({
    json: tvDetail({
      status: "Ended",
      seasons: [{ id: 1, season_number: 1, episode_count: 10, name: "Season 1", air_date: "2020-01-01", poster_path: null },
        { id: 2, season_number: 2, episode_count: 10, name: "Season 2", air_date: "2021-01-01", poster_path: null }],
      last_episode_to_air: { season_number: 2, episode_number: 10, runtime: 45 },
    }),
  }));

  await page.goto("/tv/200");
  const offer = page.getByRole("alert").filter({ hasText: "You've reached the final episode" });
  await expect(offer).toBeVisible();

  await offer.getByRole("button", { name: "Mark as watched" }).click();
  await expect(page.getByRole("dialog", { name: "Mark as Watched" })).toBeVisible();
});

test("a show still airing gets no offer", async ({ page }) => {
  await mockAuthedBase(page);
  await mockLibrarySnapshot(page);
  await page.route("**/api/episode-progress/**", (route) =>
    route.fulfill({ json: { showId: 200, season: 2, episode: 10 } satisfies EpisodeProgressData }));
  await page.route("**/api/tmdb/tv/200**", (route) => route.fulfill({
    json: tvDetail({ last_episode_to_air: { season_number: 2, episode_number: 10, runtime: 45 } }),
  }));

  await page.goto("/tv/200");
  await expect(page.getByText("Currently on")).toBeVisible();
  await expect(page.getByText("You've reached the final episode")).toHaveCount(0);
});
