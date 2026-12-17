import { test, expect, mockAuthedBase, paginated } from "./fixtures";
import type { WatchedEntryDTO, WatchlistEntryDTO } from "../src/types/domain";

// watch-date-picker: Mark as Watched logs a past day as noon of that day in
// the device's zone, and the Watched page shows that day.

const FIGHT_CLUB = {
  id: 1, mediaId: 550, mediaType: "movie", title: "Fight Club",
  posterPath: null, voteAverage: 8.4, pinnedAt: null, note: "", addedAt: "2024-01-15T10:00:00Z",
} satisfies WatchlistEntryDTO;

test.beforeEach(async ({ page }) => {
  await mockAuthedBase(page);
});

test("a picked day is sent as noon local and shown on the Watched page", async ({ page }) => {
  let stored: WatchedEntryDTO[] = [];
  let posted: Record<string, unknown> | null = null;
  await page.route("**/api/watchlist/**", (route) => route.fulfill({ json: paginated([FIGHT_CLUB]) }));
  await page.route("**/api/watched/**", async (route) => {
    if (route.request().method() === "POST") {
      posted = route.request().postDataJSON() as Record<string, unknown>;
      const entry = {
        id: 9, mediaId: 550, mediaType: "movie", title: "Fight Club", posterPath: null, voteAverage: 8.4,
        watchedAt: String(posted.watchedAt), watchedTz: "", originalLanguage: null, releaseYear: null,
        runtimeMinutes: null, platform: null,
      } satisfies WatchedEntryDTO;
      stored = [entry];
      return route.fulfill({ status: 201, json: entry });
    }
    return route.fulfill({ json: paginated(stored) });
  });

  await page.goto("/watchlist");
  await page.getByRole("button", { name: "Mark watched: Fight Club", exact: true }).click();
  const dialog = page.locator(".ant-modal");
  await dialog.getByText("Pick a date").click();
  // By id: "Day" also matches the Today and Yesterday options by label.
  const day = dialog.locator("#mark-watched-day");
  await day.click();
  await day.fill("14-02-2016");
  await day.press("Enter");
  await dialog.getByRole("button", { name: "Mark Watched" }).click();
  await expect(dialog).toBeHidden();

  expect(posted).not.toBeNull();
  const sentLocal = await page.evaluate((iso) => {
    const d = new Date(iso);
    return [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours()];
  }, String(posted!.watchedAt));
  expect(sentLocal).toEqual([2016, 2, 14, 12]);

  // Let the write settle (its toast) before leaving the page: navigating while
  // the modal closed and the write landed sometimes never committed locally.
  await expect(page.locator(".ant-message").getByText("Marked as watched")).toBeVisible();
  await page.goto("/watched");
  await expect(page.getByText("14-02-2016")).toBeVisible();
});

test("Today sends no watch time", async ({ page }) => {
  let posted: Record<string, unknown> | null = null;
  await page.route("**/api/watchlist/**", (route) => route.fulfill({ json: paginated([FIGHT_CLUB]) }));
  await page.route("**/api/watched/**", (route) => {
    if (route.request().method() === "POST") {
      posted = route.request().postDataJSON() as Record<string, unknown>;
      return route.fulfill({ status: 201, json: {
        id: 9, mediaId: 550, mediaType: "movie", title: "Fight Club", posterPath: null, voteAverage: 8.4,
        watchedAt: new Date().toISOString(), watchedTz: "", originalLanguage: null, releaseYear: null,
      } satisfies WatchedEntryDTO });
    }
    return route.fulfill({ json: paginated([]) });
  });

  await page.goto("/watchlist");
  await page.getByRole("button", { name: "Mark watched: Fight Club", exact: true }).click();
  const dialog = page.locator(".ant-modal");
  await dialog.getByRole("button", { name: "Mark Watched" }).click();
  await expect(dialog).toBeHidden();
  expect(posted).not.toBeNull();
  expect(posted!).not.toHaveProperty("watchedAt");
});
