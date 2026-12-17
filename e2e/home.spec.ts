import { test, expect, mockAuthedBase, paginated } from "./fixtures";
import type { UpNextData } from "../src/api/userApi";
import type { WatchedEntryDTO, WatchlistEntryDTO } from "../src/types/domain";

// personal-home: the signed-in start page, its strips and links, the root
// redirect and the wordmark link.

const LAST_YEAR = (() => {
  const now = new Date();
  return new Date(now.getFullYear() - 1, now.getMonth(), now.getDate(), 12).toISOString();
})();

const WATCHED = {
  id: 1, mediaId: 949, mediaType: "movie", title: "Heat", posterPath: null, voteAverage: 8,
  watchedAt: LAST_YEAR, watchedTz: "", originalLanguage: null, releaseYear: 1995, runtimeMinutes: null, platform: null,
} satisfies WatchedEntryDTO;
const LISTED = {
  id: 2, mediaId: 550, mediaType: "movie", title: "Fight Club", posterPath: null, voteAverage: 8.4,
  pinnedAt: "2026-01-02T00:00:00Z", note: "", addedAt: "2026-01-01T00:00:00Z",
} satisfies WatchlistEntryDTO;

const UP_NEXT = {
  items: [{
    id: 95396, title: "Severance", posterPath: null, season: 2, episode: 5, updatedAt: "2026-12-01T00:00:00Z",
    status: "behind", behind: 4, next: null, ended: false,
  }],
  pending: 0,
} satisfies UpNextData;

test.beforeEach(async ({ page }) => {
  await mockAuthedBase(page);
  await page.route("**/api/watched/**", (route) => route.fulfill({ json: paginated([WATCHED]) }));
  await page.route("**/api/watchlist/**", (route) => route.fulfill({ json: paginated([LISTED]) }));
  await page.route("**/api/up-next/**", (route) => route.fulfill({ json: UP_NEXT }));
});

test("the root opens Home with its strips, each linking onward", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL("/home");
  await expect(page).toHaveTitle(/Home/);

  const continueRow = page.getByRole("region", { name: "Continue watching" });
  await expect(continueRow.getByRole("link", { name: "Severance, S2 E5, 4 more aired" })).toHaveAttribute("href", "/tv/95396?season=2");
  await expect(page.getByRole("region", { name: "To rate" }).getByRole("link", { name: "Rate them" })).toBeVisible();
  await expect(page.getByRole("region", { name: "From your watchlist" }).getByRole("link", { name: "Fight Club, Pinned" })).toBeVisible();
  await expect(page.getByRole("region", { name: "On this day" }).getByRole("link", { name: "Heat, 1 year ago" })).toBeVisible();
  // The base mock's For You answer has no section: no strip.
  await expect(page.getByRole("region", { name: /For You/ })).toHaveCount(0);
});

test("Continue watching leads to Up Next", async ({ page }) => {
  await page.goto("/home");
  await page.getByRole("region", { name: "Continue watching" }).getByRole("link", { name: "See all" }).click();
  await expect(page).toHaveURL("/up-next");
  await expect(page).toHaveTitle("Up Next · CINE DB");
  const behind = page.getByRole("region", { name: "Behind" });
  await expect(behind.getByRole("link", { name: /Severance.*S2 E5, 4 more episodes aired/ })).toHaveAttribute("href", "/tv/95396");
  await expect(page.getByRole("region", { name: "Stalled" })).toHaveCount(0);
});

test("the sidebar wordmark opens Home", async ({ page, isMobile }) => {
  test.skip(isMobile, "the sidebar is hidden on phones");
  await page.route("**/api/stats/**", (route) => route.fulfill({ status: 500, json: {} }));
  await page.goto("/stats");
  await page.getByRole("link", { name: "CINE DB home" }).click();
  await expect(page).toHaveURL("/home");
});

test("phones reach Home from More and the strips don't widen the page", async ({ page, isMobile }) => {
  test.skip(!isMobile, "the bottom nav shows on phones");
  await page.goto("/watched");
  await page.getByRole("button", { name: /More/ }).click();
  await page.getByRole("link", { name: "Home" }).click();
  await expect(page).toHaveURL("/home");
  await expect(page.getByRole("region", { name: "Continue watching" })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
});
