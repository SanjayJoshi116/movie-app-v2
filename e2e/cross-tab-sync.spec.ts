import type { Page } from "@playwright/test";
import {
  test, expect, expectAllMocked, installCatchAll, mockAuthedBase, mockLibrarySnapshot, paginated, movieDetail,
} from "./fixtures";
import type { WatchedEntryDTO, WatchlistEntryDTO } from "../src/types/domain";

// cross-tab-library-sync: a title marked watched in one tab shows as watched
// on the Watchlist open in another tab, without a reload.

const WATCHLIST_ROW: WatchlistEntryDTO = {
  id: 1, mediaId: 100, mediaType: "movie", title: "Movie 1", posterPath: null, voteAverage: 7.5,
  note: "", addedAt: "2026-12-01T10:00:00Z", pinnedAt: null,
};

test("marking watched in one tab updates the Watchlist in the other", async ({ page, context }) => {
  // One server for both tabs: a watched add is seen by the next read from either.
  let watched: WatchedEntryDTO[] = [];
  const mockServer = async (p: Page) => {
    await mockAuthedBase(p);
    await mockLibrarySnapshot(p);
    await p.route("**/api/episode-progress/**", (route) => route.fulfill({ json: null }));
    await p.route("**/api/tmdb/movie/100**", (route) => route.fulfill({ json: movieDetail() }));
    await p.route("**/api/watchlist/**", (route) => route.fulfill({ json: paginated([WATCHLIST_ROW]) }));
    await p.route("**/api/watched/**", (route) => {
      const req = route.request();
      if (req.method() === "POST") {
        const body = req.postDataJSON() as { mediaId: number; mediaType: "movie" | "tv"; title: string };
        const row: WatchedEntryDTO = {
          id: 5, mediaId: body.mediaId, mediaType: body.mediaType, title: body.title, posterPath: null,
          voteAverage: 7.5, originalLanguage: null, releaseYear: null, watchedAt: new Date().toISOString(),
          watchedTz: "", runtimeMinutes: 120, platform: null,
        };
        watched = [row];
        return route.fulfill({ status: 201, json: row });
      }
      return route.fulfill({ json: paginated(watched) });
    });
  };

  // Tab A: the fixture's page, with its strict catch-all.
  await mockServer(page);
  await page.goto("/watchlist");
  await expect(page.getByRole("button", { name: "Mark watched: Movie 1" })).toBeVisible();

  // Tab B: a second page in the same browser context, with its own catch-all.
  const other = await context.newPage();
  const unmocked = await installCatchAll(other);
  await mockServer(other);
  await other.goto("/movie/100");
  await other.getByRole("button", { name: "Mark as watched" }).click();
  await other.locator(".ant-modal").getByRole("button", { name: "Mark Watched" }).click();
  await expect(other.locator(".ant-message-success")).toContainText("Marked as watched");

  // Back in tab A, with no reload: the card now offers to unmark.
  await page.bringToFront();
  await expect(page.getByRole("button", { name: "Mark unwatched: Movie 1" })).toBeVisible();
  // The background reload kept the grid on screen: no skeleton came back.
  await expect(page.locator(".ant-skeleton")).toHaveCount(0);

  expectAllMocked(unmocked);
  await other.close();
});
