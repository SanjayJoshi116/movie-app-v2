import { test, expect, mockAuthedBase } from "./fixtures";
import type { TMDBMovieSummary } from "../src/types/tmdb";

// tmdb-outage-fallback: the proxy answers saved copies as X-Cache: STALE while
// TMDB can't be reached; the app shows them, with one notice in the shell.
const NOTICE = "TMDB can't be reached right now. Showing saved data, which may be out of date.";

const MOVIES = Array.from({ length: 4 }, (_, i) => ({
  id: 200 + i,
  title: `Saved movie ${i + 1}`,
  overview: "Saved overview",
  poster_path: null,
  backdrop_path: null,
  release_date: "2024-01-01",
  vote_average: 7,
  vote_count: 500,
  genre_ids: [28],
  popularity: 100,
  original_language: "en",
} satisfies TMDBMovieSummary));

test("saved TMDB data shows with one notice, which clears on a fresh answer", async ({ page }) => {
  await mockAuthedBase(page);
  let stale = true;
  // Every TMDB call (grid, hero, genres) answers by the current mode, so no
  // unmocked fresh answer races the stale ones.
  await page.route("**/api/tmdb/**", (route) =>
    route.fulfill({
      json: { results: MOVIES, total_pages: 1, total_results: MOVIES.length, page: 1 },
      headers: { "X-Cache": stale ? "STALE" : "MISS" },
    })
  );

  await page.goto("/movies");
  await expect(page.getByRole("article")).toHaveCount(MOVIES.length, { timeout: 10_000 });
  await expect(page.getByText(NOTICE)).toHaveCount(1);
  await expect(page.getByRole("status").filter({ hasText: NOTICE })).toBeVisible();

  stale = false;
  await page.getByRole("button", { name: "Popular" }).click();
  await expect(page.getByText(NOTICE)).toHaveCount(0);
  await expect(page.getByRole("article")).toHaveCount(MOVIES.length);
});
