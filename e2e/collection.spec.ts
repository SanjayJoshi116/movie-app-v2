import { test, expect, mockAuthedBase, mockLibrarySnapshot, movieDetail, paginated } from "./fixtures";
import type { WatchedEntryDTO } from "../src/types/domain";

// collection-pages: open a collection from a movie, see progress, queue the rest.

const SEEN = {
  id: 1, mediaId: 100, mediaType: "movie", title: "Movie 1", posterPath: null, voteAverage: 8,
  watchedAt: "2025-01-01T12:00:00Z", watchedTz: "", originalLanguage: null, releaseYear: 2001, runtimeMinutes: null, platform: null,
} satisfies WatchedEntryDTO;

test.beforeEach(async ({ page }) => {
  await mockAuthedBase(page);
  // The seen movie's stored copy differs from the detail answer, so its page refreshes it.
  await mockLibrarySnapshot(page);
  await page.route("**/api/watched/**", (route) => route.fulfill({ json: paginated([SEEN]) }));
  await page.route("**/api/tmdb/movie/100**", (route) => route.fulfill({
    json: movieDetail({ belongs_to_collection: { id: 50, name: "Trilogy", poster_path: null, backdrop_path: null } }),
  }));
  await page.route("**/api/tmdb/collection/50**", (route) => route.fulfill({
    json: { id: 50, name: "Trilogy Collection", overview: "Three films.", backdrop_path: null, parts: [
      { id: 102, title: "Part Two", release_date: "2004-01-01", poster_path: null, vote_average: 7 },
      { id: 104, title: "Part Four", release_date: "", poster_path: null, vote_average: 0 },
      { id: 100, title: "Movie 1", release_date: "2001-01-01", poster_path: null, vote_average: 8 },
      { id: 103, title: "Part Three", release_date: "2007-01-01", poster_path: null, vote_average: 6 },
    ] },
  }));
});

test("from a movie to its collection: progress, marks, and adding the unseen parts", async ({ page }) => {
  const sent: { mediaId: number }[][] = [];
  await page.route("**/api/watchlist/**", (route) => {
    const req = route.request();
    if (req.method() === "POST" && req.url().includes("/watchlist/bulk/")) {
      const entries = (req.postDataJSON() as { entries: { mediaId: number }[] }).entries;
      sent.push(entries);
      return route.fulfill({ json: { added: entries.length, skipped: 0, ignored: 0, overLimit: 0 } });
    }
    return route.fulfill({ json: paginated([]) });
  });

  await page.goto("/movie/100");
  await page.getByRole("link", { name: "Part of Trilogy" }).click();
  await expect(page).toHaveURL("/collection/50");
  await expect(page).toHaveTitle(/Trilogy Collection/);
  await expect(page.getByText("1 of 3 seen")).toBeVisible();
  await expect(page.getByText("2001, Seen")).toBeVisible();
  await expect(page.getByText("Upcoming")).toBeVisible();

  await page.getByRole("button", { name: "Add unseen to watchlist (2)" }).click();
  await expect(page.getByText("Added 2 to your watchlist")).toBeVisible();
  expect(sent.flat().map((e) => e.mediaId)).toEqual([102, 103]);
});

test("an unknown collection shows not found", async ({ page }) => {
  await page.route("**/api/tmdb/collection/999**", (route) => route.fulfill({ status: 404, json: {} }));
  await page.goto("/collection/999");
  await expect(page.getByText("Collection Not Found")).toBeVisible();
});
