import { test, expect, mockAuthedBase, mockLibrarySnapshot, paginated, movieDetail } from "./fixtures";
import type { AbandonedEntryDTO, WatchedEntryDTO } from "../src/types/domain";

// did-not-finish: abandon a title from its page, find it on the shelf, and
// see marking it watched take it off.

test("abandon from the detail page, then finish it after all", async ({ page }) => {
  await mockAuthedBase(page);
  await mockLibrarySnapshot(page);
  await page.route("**/api/episode-progress/**", (route) => route.fulfill({ json: null }));
  await page.route("**/api/tmdb/movie/100**", (route) => route.fulfill({ json: movieDetail() }));

  // Stateful, like the server: a watched add takes the title off the shelf.
  let shelf: AbandonedEntryDTO[] = [];
  let watched: WatchedEntryDTO[] = [];
  await page.route("**/api/abandoned/**", (route) => {
    const req = route.request();
    if (req.method() === "POST") {
      const body = req.postDataJSON() as { mediaId: number; mediaType: "movie" | "tv"; title: string };
      const row: AbandonedEntryDTO = {
        id: 1, mediaId: body.mediaId, mediaType: body.mediaType, title: body.title, posterPath: null,
        voteAverage: 7.5, abandonedAt: new Date().toISOString(),
      };
      shelf = [row];
      return route.fulfill({ status: 201, json: row });
    }
    return route.fulfill({ json: paginated(shelf) });
  });
  await page.route("**/api/watched/**", (route) => {
    const req = route.request();
    if (req.method() === "POST") {
      const body = req.postDataJSON() as { mediaId: number; mediaType: "movie" | "tv"; title: string };
      const row: WatchedEntryDTO = {
        id: 5, mediaId: body.mediaId, mediaType: body.mediaType, title: body.title, posterPath: null, voteAverage: 7.5,
        originalLanguage: null, releaseYear: null, watchedAt: new Date().toISOString(), watchedTz: "",
        runtimeMinutes: 120, platform: null,
      };
      watched = [row];
      shelf = shelf.filter((s) => s.mediaId !== body.mediaId);
      return route.fulfill({ status: 201, json: row });
    }
    return route.fulfill({ json: paginated(watched) });
  });

  await page.goto("/movie/100");
  await page.getByRole("button", { name: "Didn't finish" }).click();
  await page.getByRole("button", { name: "Add to Didn't finish" }).click();
  await expect(page.getByText("Added to Didn't finish")).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove from Didn't finish" })).toBeVisible();

  await page.goto("/watched/didnt-finish");
  await expect(page.getByText("Didn't finish (1)")).toBeVisible();
  await expect(page.getByText("Movie 1")).toBeVisible();

  await page.goto("/movie/100");
  await page.getByRole("button", { name: "Mark as watched" }).click();
  await page.locator(".ant-modal").getByRole("button", { name: "Mark Watched" }).click();
  await expect(page.locator(".ant-message-success")).toContainText("Marked as watched");
  // Hidden at once: a watched title is never on the shelf.
  await expect(page.getByRole("button", { name: /Didn't finish/ })).toHaveCount(0);

  await page.goto("/watched/didnt-finish");
  await expect(page.getByText(/open it and choose Didn't finish/)).toBeVisible();
});
