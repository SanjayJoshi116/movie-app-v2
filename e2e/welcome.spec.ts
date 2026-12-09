import { test, expect, mockAuthedBase, paginated } from "./fixtures";
import type { RatingEntryDTO } from "../src/types/domain";
import type { TMDBMovieSummary, TMDBPaginatedResponse, TMDBTVSummary } from "../src/types";

// taste-seed spec: after sign-up, rate a few popular titles you've seen.

const page1 = <T,>(results: T[]): TMDBPaginatedResponse<T> => ({ page: 1, results, total_pages: 1, total_results: results.length });
const movie = (id: number, title: string) => ({
  id, title, poster_path: null, backdrop_path: null, overview: "", release_date: "2026-01-01",
  vote_average: 7, vote_count: 100, genre_ids: [18], popularity: 10, original_language: "en",
}) satisfies TMDBMovieSummary;
const show = (id: number, name: string) => ({
  id, name, poster_path: null, backdrop_path: null, overview: "", first_air_date: "2026-01-01",
  vote_average: 7, vote_count: 100, genre_ids: [18], popularity: 10, original_language: "en",
}) satisfies TMDBTVSummary;

test.beforeEach(async ({ page }) => {
  await mockAuthedBase(page);
  await page.route("**/api/tmdb/trending/movie/**", (route) =>
    route.fulfill({ json: page1([movie(1, "Dune"), movie(2, "Heat")]) }));
  await page.route("**/api/tmdb/trending/tv/**", (route) =>
    route.fulfill({ json: page1([show(3, "Severance")]) }));
});

test("rate a title on the welcome page, then go to For You", async ({ page }) => {
  const posts: { mediaId: number; mediaType: string; userRating: number }[] = [];
  await page.route("**/api/ratings/**", (route) => {
    const req = route.request();
    if (req.method() === "POST") {
      const body = req.postDataJSON() as { mediaId: number; mediaType: "movie"; title: string; userRating: number; review: string };
      posts.push(body);
      const dto: RatingEntryDTO = { id: 70, ...body, ratedAt: "2026-12-08T10:00:00Z" };
      return route.fulfill({ status: 201, json: dto });
    }
    return route.fulfill({ json: paginated([]) });
  });
  // For You, after continuing: nothing computed yet is fine for this test.
  await page.route("**/api/recommendations/**", (route) =>
    route.fulfill({ json: route.request().url().includes("followed-people") ? [] : { status: "ready", sections: [] } }));

  await page.goto("/welcome");
  await expect(page).toHaveTitle(/Welcome/);
  await expect(page.getByRole("heading", { name: "Rate a few titles you've seen" })).toBeVisible();
  // Movies and shows alternate.
  await expect(page.locator(".welcome-title")).toHaveText(["Dune", "Severance", "Heat"]);
  await expect(page.getByRole("button", { name: "Skip for now" }).first()).toBeVisible();

  await page.getByRole("button", { name: "Rate Dune" }).focus();
  await page.keyboard.press("Enter");
  const dialog = page.locator(".ant-modal");
  await expect(dialog).toBeVisible();
  await dialog.locator(".ant-rate-star").nth(7).click();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();

  expect(posts).toHaveLength(1);
  expect(posts[0]).toMatchObject({ mediaId: 1, mediaType: "movie" });
  await expect(page.getByRole("button", { name: `Change rating: Dune, rated ${posts[0]?.userRating}` })).toBeVisible();
  await expect(page.getByText("1 rated")).toBeVisible();

  await page.getByRole("button", { name: "Show my recommendations" }).first().click();
  await expect(page).toHaveURL(/\/recommendations$/);
});

test("a failed load shows Retry and the page still leads on", async ({ page }) => {
  let fail = true;
  await page.route("**/api/tmdb/trending/movie/**", (route) =>
    fail ? route.fulfill({ status: 502, json: {} }) : route.fulfill({ json: page1([movie(1, "Dune")]) }));

  await page.goto("/welcome");
  await expect(page.getByText("Couldn't load popular titles")).toBeVisible();
  await expect(page.getByRole("button", { name: "Skip for now" })).toBeVisible();
  fail = false;
  await page.getByRole("button", { name: /Retry/ }).click();
  await expect(page.getByRole("button", { name: "Rate Dune" })).toBeVisible();
});
