import { test, expect, mockAuthedBase, mockLibrarySnapshot, paginated, movieDetail } from "./fixtures";
import type { RewatchDTO, WatchedEntryDTO } from "../src/types/domain";

// rewatches: log a later viewing from the title's page, see both days, and
// be asked before unmarking takes it along.

test("log a rewatch, then unmark the title with it", async ({ page }) => {
  await mockAuthedBase(page);
  await mockLibrarySnapshot(page);
  await page.route("**/api/tmdb/movie/100**", (route) => route.fulfill({ json: movieDetail() }));

  // Stateful, like the server: the watch's removal takes the rewatches.
  let watched: WatchedEntryDTO[] = [{
    id: 5, mediaId: 100, mediaType: "movie", title: "Movie 1", posterPath: null, voteAverage: 8, originalLanguage: null,
    releaseYear: 2024, watchedAt: "2024-05-04T12:00:00Z", watchedTz: "", runtimeMinutes: 120, platform: null,
  }];
  let rewatches: RewatchDTO[] = [];
  await page.route("**/api/watched/**", (route) => {
    if (route.request().method() === "DELETE") {
      watched = [];
      rewatches = [];
      return route.fulfill({ status: 204, body: "" });
    }
    return route.fulfill({ json: paginated(watched) });
  });
  await page.route("**/api/rewatches/**", (route) => {
    if (route.request().method() === "POST") {
      const row: RewatchDTO = {
        id: 9, mediaId: 100, mediaType: "movie", watchedAt: new Date().toISOString(), watchedTz: "", runtimeMinutes: 120,
        platform: null,
      };
      rewatches = [row];
      return route.fulfill({ status: 201, json: row });
    }
    return route.fulfill({ json: paginated(rewatches) });
  });

  await page.goto("/movie/100");
  await page.getByRole("button", { name: "Log a rewatch" }).click();
  await page.locator(".ant-modal").getByRole("button", { name: "Log Rewatch" }).click();
  await expect(page.locator(".ant-message-success")).toContainText("Rewatch logged");

  await page.getByRole("button", { name: "Watched 2×" }).click();
  const viewings = page.getByRole("dialog", { name: "Movie 1: watched 2×" });
  await expect(viewings.getByRole("listitem")).toHaveCount(2);
  await expect(viewings.getByRole("listitem").last()).toContainText("04-05-2024 (first watch)");
  await viewings.getByRole("button", { name: "Close" }).click();
  await expect(viewings).toBeHidden();

  await page.getByRole("button", { name: "Unmark as watched" }).click();
  await expect(page.getByText(/Also removes 1 rewatch of Movie 1/)).toBeVisible();
  await page.getByRole("button", { name: "Mark Unwatched" }).click();
  await expect(page.getByRole("button", { name: "Mark as watched" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Log a rewatch" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Undo" })).toHaveCount(0);
});
