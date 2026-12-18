import type { Locator, Page } from "@playwright/test";
import { test, expect, mockAuthedBase, movieDetail, paginated } from "./fixtures";
import { openStats, stats } from "./statsFixtures";
import type { TMDBMovieSummary } from "../src/types/tmdb";
import type { RatingEntryDTO } from "../src/types/domain";

/**
 * forced-colors-support: in a Windows contrast theme every state mark still
 * shows. Checked as computed styles, so it holds whether or not Chromium's
 * emulation also repaints with the system palette.
 */

// Not a runner option in this Playwright: emulated per page, before each test navigates.
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
});
test.skip(({ isMobile }) => isMobile, "the sidebar and its filter button are desktop controls");

const MOVIES = Array.from({ length: 3 }, (_, i) => ({
  id: 100 + i, title: `Movie ${i + 1}`, overview: "", poster_path: null, backdrop_path: null,
  release_date: "2024-01-01", vote_average: 7, vote_count: 500, genre_ids: [28], popularity: 100,
  original_language: "en",
} satisfies TMDBMovieSummary));

const style = (loc: Locator, prop: string) =>
  loc.evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), prop);

/** The browser's computed Highlight, to compare marks against. */
async function highlight(page: Page): Promise<string> {
  return page.evaluate(() => {
    const probe = document.createElement("div");
    probe.style.forcedColorAdjust = "none";
    probe.style.backgroundColor = "Highlight";
    document.body.appendChild(probe);
    const value = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return value;
  });
}

test.beforeEach(async ({ page }) => {
  await mockAuthedBase(page);
  const list = { results: MOVIES, total_pages: 1, total_results: 3, page: 1 };
  await page.route("**/api/tmdb/discover/movie**", (route) => route.fulfill({ json: list }));
  await page.route("**/api/tmdb/trending/**", (route) => route.fulfill({ json: list }));
  await page.route("**/api/tmdb/movie/popular**", (route) => route.fulfill({ json: list }));
});

test("the emulation turns the media query on", async ({ page }) => {
  await page.goto("/watchlist");
  expect(await page.evaluate(() => matchMedia("(forced-colors: active)").matches)).toBe(true);
});

test("the selected sidebar entry and the poster cards keep a visible mark", async ({ page }) => {
  await page.goto("/movies");
  const selected = page.locator(".app-sidebar .ant-menu-item-selected");
  await expect(selected).toBeVisible();
  expect(await style(selected, "outline-style")).toBe("solid");
  expect(parseFloat(await style(selected, "outline-width"))).toBeGreaterThanOrEqual(2);

  const card = page.getByRole("article").first().locator(".glass-card").first();
  await expect(card).toBeVisible();
  expect(await style(card, "border-top-style")).toBe("solid");
  expect(parseFloat(await style(card, "border-top-width"))).toBeGreaterThanOrEqual(1);
});

test("the phone bar's active entry keeps a visible mark", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto("/movies");
  const active = page.locator(".app-bottom-nav").getByRole("link", { name: "Movies" });
  await expect(active).toHaveAttribute("aria-current", "page");
  expect(await style(active, "outline-style")).toBe("solid");
  expect(parseFloat(await style(active, "outline-width"))).toBeGreaterThanOrEqual(2);
});

test("a switch shows whether it is on", async ({ page }) => {
  await page.goto("/movies");
  await page.getByRole("button", { name: /Toggle filters/ }).click();
  const sw = page.getByRole("switch", { name: "Include Adult Content" });
  await expect(sw).toBeVisible();
  const off = await style(sw, "background-color");
  await sw.click();
  await expect(sw).toHaveAttribute("aria-checked", "true");
  // Off the switch, so no :hover rule applies, and past antd's transition.
  await page.mouse.move(0, 0);
  const hl = await highlight(page);
  await expect.poll(() => style(sw, "background-color")).toBe(hl);
  expect(hl).not.toBe(off);
  // Hovering it again keeps the system color.
  await sw.hover();
  await expect.poll(() => style(sw, "background-color")).toBe(hl);
});

test("picked rating stars differ from empty ones", async ({ page }) => {
  const rating = {
    id: 7, mediaId: 100, mediaType: "movie", title: "Movie 1",
    userRating: 7, review: "", ratedAt: "2026-10-06T12:00:00Z",
  } satisfies RatingEntryDTO;
  await page.route("**/api/ratings/**", (route) => route.fulfill({ json: paginated([rating]) }));
  await page.route("**/api/tmdb/movie/100**", (route) => route.fulfill({ json: movieDetail() }));
  await page.goto("/movie/100");
  await page.getByRole("button", { name: /Rate this movie/ }).click();
  const dialog = page.getByRole("dialog", { name: "Rate: Movie 1" });
  await expect(dialog).toBeVisible();

  const full = dialog.locator(".ant-rate-star-full .ant-rate-star-second").first();
  const empty = dialog.locator(".ant-rate-star-zero .ant-rate-star-second").first();
  await expect(full).toBeAttached();
  await expect(empty).toBeAttached();
  expect(await style(full, "color")).not.toBe(await style(empty, "color"));

  // The dialog panel keeps an edge too.
  expect(await style(page.locator(".ant-modal-content").first(), "border-top-style")).toBe("solid");
});

test("the chosen segmented option is marked (Mark as Watched)", async ({ page }) => {
  await page.route("**/api/tmdb/movie/100**", (route) => route.fulfill({ json: movieDetail() }));
  await page.goto("/movie/100");
  await page.getByRole("button", { name: /Mark as watched/ }).click();
  const selected = page.getByRole("dialog").locator(".ant-segmented-item-selected").first();
  await expect(selected).toBeVisible();
  expect(await style(selected, "outline-style")).toBe("solid");
});

test("the active tab's ink bar is Highlight (Search)", async ({ page }) => {
  await page.goto("/search?q=matrix");
  const ink = page.locator(".ant-tabs-ink-bar").first();
  await expect(ink).toBeAttached();
  expect(await style(ink, "background-color")).toBe(await highlight(page));
});

test("the checked radio button is outlined (Anime toggle)", async ({ page }) => {
  // The Anime TV/Movies toggle is a radio-button group: the checked one is outlined.
  await page.goto("/anime");
  const checked = page.locator(".ant-radio-button-wrapper-checked").first();
  await expect(checked).toBeVisible();
  expect(await style(checked, "outline-style")).toBe("solid");
  // The active category button loses its gold fill: it is outlined instead.
  const pressed = page.locator('.ant-btn[aria-pressed="true"]').first();
  await expect(pressed).toBeVisible();
  expect(await style(pressed, "outline-style")).toBe("solid");
  const other = page.locator('.ant-btn[aria-pressed="false"]').first();
  expect(await style(other, "outline-style")).toBe("none");
});

test("the Stats charts keep their fills, with an edge", async ({ page }) => {
  await openStats(page, stats({ totalWatched: 4, moviesCount: 3, tvCount: 1 }));
  const bar = page.locator(".stats-page .recharts-bar-rectangle path").first();
  const sector = page.locator(".stats-page .recharts-pie-sector path").first();
  const cell = page.locator(".stats-page .heatmap-cell").first();
  for (const shape of [bar, sector, cell]) {
    await expect(shape).toBeVisible();
    // Retried: Recharts can replace a shape while it settles, and a detached one has no styles.
    await expect(shape).toHaveCSS("forced-color-adjust", "none");
  }
  await expect.poll(async () => parseFloat(await style(bar, "stroke-width"))).toBeGreaterThanOrEqual(1);
  await expect.poll(() => style(sector, "stroke")).toMatch(/^(?!none$)./);
  expect(await style(cell, "outline-style")).toBe("solid");
});

test("the heatmap's current day is outlined in Highlight", async ({ page }) => {
  await openStats(page, stats());
  await page.getByRole("group", { name: /Watch activity by day/ }).focus();
  const active = page.locator(".stats-page .heatmap-cell-active");
  await expect(active).toHaveCount(1);
  expect(await style(active, "outline-color")).toBe(await highlight(page));
  expect(parseFloat(await style(active, "outline-width"))).toBeGreaterThanOrEqual(2);
});
