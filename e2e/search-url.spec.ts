import type { Page } from "@playwright/test";
import { test, expect, mockAuthedBase, movieDetail } from "./fixtures";

// view-state-restore spec: a search is addressable by URL (term + tab).

const page1 = (results: unknown[]) => ({ results, page: 1, total_pages: 1, total_results: results.length });

async function mockSearch(page: Page) {
  await page.route("**/api/tmdb/search/person**", (r) => {
    const q = new URL(r.request().url()).searchParams.get("query");
    return r.fulfill({ json: page1([{ id: 525, name: `Person for ${q}`, profile_path: null, known_for_department: "Directing", popularity: 9 }]) });
  });
  await page.route("**/api/tmdb/search/tv**", (r) => {
    const q = new URL(r.request().url()).searchParams.get("query");
    return r.fulfill({ json: page1([{ id: 1396, name: `Show for ${q}`, first_air_date: "2008-01-20", poster_path: null, vote_average: 9, genre_ids: [] }]) });
  });
  await page.route("**/api/tmdb/search/movie**", (r) => r.fulfill({ json: page1([]) }));
}

test.beforeEach(async ({ page }) => {
  await mockAuthedBase(page);
  await mockSearch(page);
});

test("reloading a search URL shows the same results and tab", async ({ page }) => {
  await page.goto("/search?q=nolan&tab=people");
  await expect(page.locator(".ant-tabs-tab-active")).toHaveText("People");
  await expect(page.getByText("Person for nolan")).toBeVisible();

  await page.reload();
  await expect(page.locator(".ant-tabs-tab-active")).toHaveText("People");
  await expect(page.getByText("Person for nolan")).toBeVisible();
});

test("a new search from the TV tab stays on the TV tab", async ({ page }, testInfo) => {
  await page.goto("/search?q=breaking&tab=tv");
  await expect(page.getByText("Show for breaking")).toBeVisible();

  if (testInfo.project.name === "mobile-chrome") {
    await page.locator(".app-bottom-nav").getByRole("button", { name: "Search" }).click();
  }
  const box = page.getByPlaceholder(/search/i).filter({ visible: true });
  await box.fill("better call");
  await box.press("Enter");

  await expect(page).toHaveURL("/search?q=better+call&tab=tv");
  await expect(page.locator(".ant-tabs-tab-active")).toHaveText("TV Shows");
  await expect(page.getByText("Show for better call")).toBeVisible();
});

test("the search box shows the term from the address and from a picked recent search", async ({ page }, testInfo) => {
  const openBox = async () => {
    // The phone's search box lives in a drawer that may still be open.
    if (testInfo.project.name === "mobile-chrome" && !(await page.locator("#mobile-search").isVisible())) {
      await page.locator(".app-bottom-nav").getByRole("button", { name: "Search" }).click();
    }
    return page.getByPlaceholder(/search movies/i).filter({ visible: true });
  };
  await page.goto("/search?q=nolan&tab=people");
  await expect(page.getByText("Person for nolan")).toBeVisible();
  await expect(await openBox()).toHaveValue("nolan");

  // Record two recent searches from the box, then pick the first one again.
  for (const term of ["fincher", "villeneuve"]) {
    const box = await openBox();
    await box.fill(term);
    await box.press("Enter");
    await expect(page.getByText(`Person for ${term}`)).toBeVisible();
  }
  const box = await openBox();
  await box.fill("");
  await box.blur();
  await box.click();
  await page.getByRole("menuitem", { name: "fincher" }).click();
  await expect(page.getByText("Person for fincher")).toBeVisible();
  await expect(await openBox()).toHaveValue("fincher");
});

test.describe("links from other sites (paste-link)", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/api/tmdb/movie/100**", (r) => r.fulfill({ json: movieDetail() }));
  });

  const paste = async (page: Page, project: string, text: string) => {
    if (project === "mobile-chrome") {
      await page.locator(".app-bottom-nav").getByRole("button", { name: "Search" }).click();
    }
    const box = page.getByPlaceholder(/search movies/i).filter({ visible: true });
    await box.fill(text);
    await box.press("Enter");
  };

  test("a TMDB link opens its page, and Back returns to the page before", async ({ page }, testInfo) => {
    await page.goto("/lists");
    await expect(page).toHaveTitle("My Lists · CINE DB");
    await paste(page, testInfo.project.name, "https://www.themoviedb.org/movie/100-movie-1?language=de");
    await expect(page).toHaveURL("/movie/100");
    await expect(page).toHaveTitle("Movie 1 · CINE DB");
    await page.goBack();
    await expect(page).toHaveURL("/lists");
  });

  test("an IMDb link is looked up and opens the match", async ({ page }, testInfo) => {
    await page.route("**/api/tmdb/find/tt0137523**", (r) => r.fulfill({ json: {
      movie_results: [{ id: 100 }], tv_results: [], person_results: [], tv_episode_results: [], tv_season_results: [],
    } }));
    await page.goto("/lists");
    await expect(page).toHaveTitle("My Lists · CINE DB");
    await paste(page, testInfo.project.name, "https://m.imdb.com/title/tt0137523/?ref_=nv_sr_1");
    await expect(page).toHaveURL("/movie/100");
    await expect(page).toHaveTitle("Movie 1 · CINE DB");
  });
});
