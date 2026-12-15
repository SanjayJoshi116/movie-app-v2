import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";
import { localDay, openStats, stats } from "./statsFixtures";

const dmy = (iso: string) => iso.split("-").reverse().join("-");

const card = (page: Page, title: string) => page.locator(".ant-card").filter({ hasText: title });
const bubble = (page: Page) => page.locator("body > div").filter({ hasText: / — \d+ items?$/ });

test("Rating by Genre tooltip says Avg rating, not the field name", async ({ page }) => {
  await openStats(page, stats());
  const bar = card(page, "Rating by Genre").locator(".recharts-bar-rectangle").first();
  await bar.hover();
  await expect(page.getByText("7.3 Avg rating")).toBeVisible();
  await expect(page.getByText(/avgRating/)).toHaveCount(0);
});

test("the heatmap is one tab stop read with the arrow keys", async ({ page }) => {
  await openStats(page, stats());
  const grid = page.getByRole("group", { name: /Watch activity by day/ });
  await grid.focus();
  // Focus starts on today; Up is the previous day (rows are weekdays).
  await expect(bubble(page)).toHaveText(`${dmy(localDay(0))} — 0 items`);
  await page.keyboard.press("ArrowUp");
  await expect(bubble(page)).toHaveText(`${dmy(localDay(1))} — 2 items`);
  await expect(page.locator("#heatmap-active-day")).toHaveText(`${dmy(localDay(1))} — 2 items`);
  await page.keyboard.press("ArrowLeft");
  await expect(bubble(page)).toHaveText(`${dmy(localDay(8))} — 0 items`);
  await page.keyboard.press("ArrowRight");
  await expect(bubble(page)).toHaveText(`${dmy(localDay(1))} — 2 items`);
  // A week past yesterday is in the future: clamped to today.
  await page.keyboard.press("ArrowRight");
  await expect(bubble(page)).toHaveText(`${dmy(localDay(0))} — 0 items`);

  await page.keyboard.press("Tab");
  await expect(grid).not.toBeFocused();
  await expect(bubble(page)).toHaveCount(0);
});

test("the heatmap explains it counts watches", async ({ page, isMobile }) => {
  await openStats(page, stats());
  const info = card(page, "Activity Heatmap").locator(".anticon-info-circle").first();
  // Phones have no hover: a tap opens the tooltip there.
  if (isMobile) await info.tap();
  else await info.hover();
  await expect(page.getByText("Counts the titles you marked watched each day.")).toBeVisible();
});

test("Top Genres without genre data says they're being looked up", async ({ page }) => {
  await openStats(page, stats({ topGenres: [] }));
  await expect(card(page, "Top Genres")).toContainText("Genres are still being looked up");
  await expect(card(page, "Top Genres").getByRole("link")).toHaveCount(0);
});

test("a month with no watches is plotted, not skipped", async ({ page }) => {
  await openStats(page, stats());
  const chart = card(page, "Watch Activity by Month");
  await expect(chart.locator(".recharts-cartesian-axis-tick-value").filter({ hasText: "Feb 2026" })).toBeVisible();
});

// watch-stats (rating-hot-takes): Hot takes from the stats response.
test("Hot takes show the habit, contrarian score and linked titles", async ({ page }) => {
  await openStats(page, stats({
    ratingHabits: {
      count: 7, minCount: 5, unratedCount: 2, avgOffset: -0.6, contrarianScore: 1.9,
      guiltyPleasures: [{ mediaId: 550, mediaType: "movie", title: "Fight Club", posterPath: null, userRating: 10, tmdbRating: 8.4, gap: 1.6 }],
      notForYou: [{ mediaId: 1396, mediaType: "tv", title: "Breaking Bad", posterPath: null, userRating: 6, tmdbRating: 8.9, gap: -2.9 }],
    },
  }));
  const hot = card(page, "Hot Takes");
  await expect(hot.getByText("You rate 0.6 below TMDB on average.")).toBeVisible();
  await expect(hot.getByText("1.9", { exact: true })).toBeVisible();
  await expect(hot.getByRole("link", { name: "Fight Club: You 10 · TMDB 8.4" })).toHaveAttribute("href", "/movie/550");
  await expect(hot.getByRole("link", { name: "Breaking Bad: You 6 · TMDB 8.9" })).toHaveAttribute("href", "/tv/1396");
});

test("Hot takes below the minimum point to the rate page", async ({ page }) => {
  await openStats(page, stats());
  const hot = card(page, "Hot Takes");
  await expect(hot.getByText(/Rate 2 more watched titles/)).toBeVisible();
  await expect(hot.getByRole("link", { name: "Rate your watched titles" })).toHaveAttribute("href", "/watched/rate");
});

test("Movies vs TV shows each share in the legend, with no labels outside the ring", async ({ page }) => {
  await openStats(page, stats({ totalWatched: 4, moviesCount: 3, tvCount: 1 }));
  const donut = card(page, "Movies vs TV Shows");
  await expect(donut.locator(".recharts-legend-item-text").filter({ hasText: "Movies 75%" })).toBeVisible();
  await expect(donut.locator(".recharts-legend-item-text").filter({ hasText: "TV Shows 25%" })).toBeVisible();
  await expect(donut.locator(".recharts-pie-labels")).toHaveCount(0);
});
