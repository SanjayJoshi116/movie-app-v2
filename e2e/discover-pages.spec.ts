import { test, expect, mockAuthedBase, movieDetail } from "./fixtures";

// company-keyword-pages: from a movie's studio to the company page, switch to
// TV, open a title and come Back to the same page.

const page1 = (type: "movie" | "tv", ids: number[], totalPages: number) => ({
  results: ids.map((id) => (type === "movie"
    ? { id, title: `Movie ${id}`, poster_path: null, vote_average: 7, release_date: "2020-01-01", genre_ids: [] }
    : { id, name: `Show ${id}`, poster_path: null, vote_average: 7, first_air_date: "2020-01-01", genre_ids: [] })),
  page: 1, total_pages: totalPages, total_results: ids.length * totalPages,
});

test.beforeEach(async ({ page }) => {
  await mockAuthedBase(page);
  await page.route("**/api/tmdb/movie/550**", (route) => route.fulfill({
    json: movieDetail({
      id: 550, title: "Fight Club",
      production_companies: [{ id: 41077, name: "A24", logo_path: null, origin_country: "US" }],
      keywords: { id: 550, keywords: [{ id: 4379, name: "time loop" }] },
    }),
  }));
  await page.route("**/api/tmdb/company/41077**", (route) => route.fulfill({ json: { id: 41077, name: "A24", logo_path: null } }));
  await page.route("**/api/tmdb/discover/movie**", (route) => {
    const p = Number(new URL(route.request().url()).searchParams.get("page") ?? 1);
    const ids = Array.from({ length: 20 }, (_, i) => (p - 1) * 20 + i + 1);
    return route.fulfill({ json: { ...page1("movie", ids, 3), page: p } });
  });
  await page.route("**/api/tmdb/discover/tv**", (route) => route.fulfill({ json: page1("tv", [900, 901], 1) }));
  await page.route("**/api/tmdb/movie/2**", (route) => route.fulfill({ json: movieDetail({ id: 2, title: "Movie 2" }) }));
});

test("studio link, Movies/TV switch, and Back restores the grid", async ({ page }) => {
  await page.goto("/movie/550");
  await expect(page.getByRole("link", { name: "time loop" })).toHaveAttribute("href", "/keyword/4379");
  await page.getByRole("link", { name: "A24" }).click();
  await expect(page).toHaveURL("/company/41077");
  await expect(page.getByRole("heading", { name: "A24" })).toBeVisible();

  const grid = page.getByRole("region", { name: "Movie results" });
  await expect(grid.getByText("Movie 1", { exact: true })).toBeVisible();

  // The page's own Movies/TV switch, not the sidebar's links of the same names.
  const typeSwitch = page.locator(".ant-segmented");
  await typeSwitch.getByText("TV", { exact: true }).click();
  await expect(page).toHaveURL("/company/41077?type=tv");
  await expect(page.getByRole("region", { name: "TV results" }).getByText("Show 900")).toBeVisible();

  await typeSwitch.getByText("Movies", { exact: true }).click();
  await expect(grid.getByText("Movie 2", { exact: true })).toBeVisible();
  await grid.getByRole("link", { name: "Movie 2" }).first().click();
  await expect(page).toHaveURL("/movie/2");
  await page.goBack();
  await expect(page).toHaveURL("/company/41077");
  await expect(page.getByRole("region", { name: "Movie results" }).getByText("Movie 2", { exact: true })).toBeVisible();
});

test("an unknown keyword shows not found", async ({ page }) => {
  await page.route("**/api/tmdb/keyword/999999999**", (route) => route.fulfill({ status: 404, json: {} }));
  await page.goto("/keyword/999999999");
  await expect(page.getByText("Keyword Not Found")).toBeVisible();
});
