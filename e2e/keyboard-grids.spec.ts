import { test, expect, mockAuthedBase, paginated } from "./fixtures";
import type { TMDBMovieSummary } from "../src/types/tmdb";
import type { WatchlistEntryDTO } from "../src/types/domain";

// keyboard-grids: arrows move card to card by position, `w` on a focused card
// is its watchlist button, `?` opens the key list.

test.skip(({ isMobile }) => isMobile, "arrow and letter keys are a desktop keyboard feature");

const MOVIES = Array.from({ length: 12 }, (_, i) => ({
  id: 100 + i,
  title: `Movie ${i + 1}`,
  overview: "Test overview",
  poster_path: null,
  backdrop_path: null,
  release_date: "2024-01-01",
  vote_average: 7,
  vote_count: 500,
  genre_ids: [28],
  popularity: 100,
  original_language: "en",
} satisfies TMDBMovieSummary));

const posterLink = (n: number) => `a.card-link[aria-label="Movie ${n}"]`;

test.beforeEach(async ({ page }) => {
  await mockAuthedBase(page);
  const list = { results: MOVIES, total_pages: 1, total_results: MOVIES.length, page: 1 };
  await page.route("**/api/tmdb/discover/movie**", (route) => route.fulfill({ json: list }));
  await page.route("**/api/tmdb/trending/**", (route) => route.fulfill({ json: list }));
  await page.route("**/api/tmdb/movie/**", (route) => route.fulfill({ json: list }));
});

test("arrow keys move focus across the Movies grid", async ({ page }) => {
  await page.goto("/movies");
  await expect(page.locator(posterLink(1))).toBeVisible({ timeout: 10_000 });

  // Columns come from CSS; read the row length from the rendered tops.
  const perRow = await page.locator("a.card-link").evaluateAll((links) => {
    const firstTop = links[0]?.getBoundingClientRect().top ?? 0;
    return links.filter((l) => Math.abs(l.getBoundingClientRect().top - firstTop) < 4).length;
  });
  expect(perRow).toBeGreaterThan(1);

  await page.locator(posterLink(1)).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(posterLink(2))).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator(posterLink(2 + perRow))).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(page.locator(posterLink(2))).toBeFocused();
  await page.keyboard.press("End");
  await expect(page.locator(posterLink(MOVIES.length))).toBeFocused();
  await page.keyboard.press("Home");
  await expect(page.locator(posterLink(1))).toBeFocused();
});

test("w on a focused card adds it to the watchlist", async ({ page }) => {
  const posted: Record<string, unknown>[] = [];
  await page.route("**/api/watchlist/**", (route) => {
    const req = route.request();
    if (req.method() === "POST") {
      const body = req.postDataJSON() as Record<string, unknown>;
      posted.push(body);
      return route.fulfill({
        status: 201,
        json: {
          id: 1, mediaId: 100, mediaType: "movie", title: "Movie 1", posterPath: null,
          voteAverage: 7, note: "", addedAt: "2026-12-12T10:00:00Z", pinnedAt: null,
        } satisfies WatchlistEntryDTO,
      });
    }
    return route.fulfill({ json: paginated([]) });
  });

  await page.goto("/movies");
  await expect(page.locator(posterLink(1))).toBeVisible({ timeout: 10_000 });
  await page.locator(posterLink(1)).focus();
  await page.keyboard.press("w");

  await expect(page.getByRole("button", { name: "Remove from watchlist: Movie 1" })).toBeVisible();
  await expect(page.getByText("Added to watchlist")).toBeVisible();
  await expect(page.locator(posterLink(1))).toBeFocused();
  expect(posted).toHaveLength(1);
  expect(posted[0]).toMatchObject({ mediaId: 100, mediaType: "movie" });
});

test("? opens the key list and Escape closes it", async ({ page }) => {
  await page.goto("/movies");
  await expect(page.locator(posterLink(1))).toBeVisible({ timeout: 10_000 });
  await page.locator(posterLink(1)).focus();
  await page.keyboard.press("?");
  const dialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("Card above or below");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page.locator(posterLink(1))).toBeFocused();
});
