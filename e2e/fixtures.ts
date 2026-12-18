import { test as base, expect, type Locator, type Page } from "@playwright/test";
import type { AuthUser } from "../src/types/domain";

/**
 * Shared e2e fixtures. Specs import `test`/`expect` from here, not from
 * "@playwright/test", so every test gets the `unmocked` catch-all.
 *
 * Playwright checks routes last-registered-first. The catch-all is registered
 * before the test body runs, so any `page.route()` a test or `mockAuthedBase`
 * adds wins over it.
 */

// `satisfies` the app's own API types, so a renamed or missing field is a
// type error (npm run typecheck covers e2e/) instead of a silently wrong mock.
export const MOCK_USER = {
  id: 1, username: "testuser", email: "t@t.com", first_name: "", last_name: "",
  is_staff: false, avatar_url: null, email_verified: false,
} satisfies AuthUser;
const MOCK_TOKENS = { access: "fake-access", refresh: "fake-refresh" };

const EMPTY_TMDB_PAGE = { results: [], total_pages: 1, total_results: 0, page: 1 };

/** The real list-endpoint response shape (DRF pagination), not a bare array.
 *  One page by default; pass `next` (and the total `count`) to serve a page of
 *  a longer list. */
export function paginated<T>(
  items: T[],
  { next = null, count = items.length }: { next?: string | null; count?: number } = {},
) {
  return { count, next, previous: null, results: items };
}

/** The strict catch-all every test page gets: returns the list of unmocked
 *  app API calls, which `expectAllMocked` fails on. A test that opens a
 *  second page (another tab) installs it there too. */
export async function installCatchAll(page: Page): Promise<string[]> {
  const urls: string[] = [];
  await page.route("**/api/**", (route) => {
    const url = route.request().url();
    // Decorative TMDB calls (hero banner, providers...) get an empty page
    // rather than failing every test that doesn't care about them.
    if (url.includes("/api/tmdb/")) return route.fulfill({ json: EMPTY_TMDB_PAGE });
    urls.push(`${route.request().method()} ${url}`);
    return route.fulfill({ status: 501, json: { detail: `unmocked: ${url}` } });
  });
  // Signed-out pages read the registration mode on load (registration-modes).
  // Registered after the catch-all, so it wins; a test's own route wins over it.
  await page.route("**/api/auth/config/**", (route) => route.fulfill({ json: { registration: "open" } }));
  return urls;
}

export function expectAllMocked(urls: string[]) {
  expect(urls, `Unmocked app API calls (add a page.route for each):\n${urls.join("\n")}`).toEqual([]);
}

export const test = base.extend<{ unmocked: string[] }>({
  unmocked: [
    async ({ page }, use) => {
      const urls = await installCatchAll(page);
      await use(urls);
      expectAllMocked(urls);
    },
    { auto: true },
  ],
});

export { expect };

/** Seed a signed-in session in localStorage before the app boots. */
export async function seedAuth(page: Page) {
  await page.addInitScript((data) => {
    localStorage.setItem("cinedb_access", data.access);
    localStorage.setItem("cinedb_refresh", data.refresh);
    localStorage.setItem("cinedb_user", JSON.stringify(data.user));
  }, { ...MOCK_TOKENS, user: MOCK_USER });
}

/**
 * Every API call the app makes on any authenticated page. Trailing `**`
 * matters: fetchAllPages() always appends `?page=N`.
 */
export async function mockAppApi(page: Page) {
  for (const path of ["watchlist", "watched", "ratings", "lists", "followed-people", "abandoned", "rewatches"]) {
    await page.route(`**/api/${path}/**`, (route) => route.fulfill({ json: paginated([]) }));
  }
  await page.route("**/api/notifications/new-releases/**", (route) =>
    route.fulfill({ json: { items: [], unreadCount: 0 } })
  );
  await page.route("**/api/notifications/mark-seen/**", (route) => route.fulfill({ status: 204, body: "" }));
  // Read only where shown (the Following page's hidden titles); empty by default.
  await page.route("**/api/notifications/muted/**", (route) => route.fulfill({ json: paginated([]) }));
  // Titles hidden from For You: read by Export All and For You's Hidden list.
  await page.route("**/api/recommendations/dismissed/**", (route) => route.fulfill({ json: paginated([]) }));
  // follow-suggestions: none by default; the hidden people (Following page, Export All) registered
  // after, so their narrower pattern wins.
  await page.route("**/api/follow-suggestions/**", (route) => route.fulfill({ json: [] }));
  await page.route("**/api/follow-suggestions/hidden/**", (route) => route.fulfill({ json: paginated([]) }));
  // Every show's progress (backup export); a TV page's own overrides it.
  await page.route("**/api/episode-progress/**", (route) => route.fulfill({ json: paginated([]) }));
  // Home (personal-home): Continue watching (up-next) and the For You strip. Empty by default.
  await page.route("**/api/up-next/**", (route) => route.fulfill({ json: { items: [], pending: 0 } }));
  await page.route("**/api/recommendations/for-you/**", (route) =>
    route.fulfill({ json: { status: "ready", sections: [], detailsPending: 0, tmdbBudgetSpent: false, seedCount: 0 } })
  );
  // Followed studios (follow-studios): the Following page's Studios section and company pages.
  await page.route("**/api/followed-companies/**", (route) => route.fulfill({ json: paginated([]) }));
  // The user's streaming services (my-services): a plain list, read wherever providers show.
  await page.route("**/api/my-services/**", (route) => route.fulfill({ json: [] }));
  // Read by an empty Watched or Watchlist page to offer a TMDB import; not connected by default.
  await page.route("**/api/tmdb-auth/status/**", (route) =>
    route.fulfill({ json: { connected: false, needsReconnect: false } })
  );
}

/** The stored-copy refresh a detail page sends when it opens a library title
 *  stored stale (library-snapshots). Returns the request bodies sent. */
export async function mockLibrarySnapshot(page: Page): Promise<Record<string, unknown>[]> {
  const bodies: Record<string, unknown>[] = [];
  await page.route("**/api/library/snapshot/**", (route) => {
    bodies.push(route.request().postDataJSON() as Record<string, unknown>);
    return route.fulfill({ json: { updated: 1 } });
  });
  return bodies;
}

/** Signed-in session plus `mockAppApi`. */
export async function mockAuthedBase(page: Page) {
  await seedAuth(page);
  await mockAppApi(page);
}

/** A movie detail response with every append_to_response part present. */
export function movieDetail(overrides: Record<string, unknown> = {}) {
  return {
    id: 100, title: "Movie 1", overview: "Test", release_date: "2024-01-01",
    poster_path: null, backdrop_path: null, genres: [], runtime: 120,
    vote_average: 7.5, vote_count: 200, status: "Released",
    original_language: "en", budget: 0, revenue: 0,
    credits: { cast: [], crew: [] }, images: { backdrops: [] },
    videos: { results: [] }, recommendations: { results: [] },
    reviews: { results: [], total_pages: 1 },
    similar: { results: [], total_pages: 1 },
    "watch/providers": { results: {} },
    release_dates: { results: [] },
    ...overrides,
  };
}

/** A TV detail response with every append_to_response part present. */
export function tvDetail(overrides: Record<string, unknown> = {}) {
  return {
    id: 200, name: "Show 1", overview: "Test", first_air_date: "2020-01-01",
    poster_path: null, backdrop_path: null, genres: [], episode_run_time: [],
    number_of_seasons: 2, number_of_episodes: 20, seasons: [], networks: [],
    vote_average: 7.5, vote_count: 200, status: "Returning Series",
    original_language: "en", created_by: [],
    external_ids: {}, aggregate_credits: { cast: [], crew: [] }, images: { backdrops: [] },
    videos: { results: [] }, recommendations: { results: [] },
    reviews: { results: [], total_pages: 1 },
    similar: { results: [], total_pages: 1 },
    "watch/providers": { results: {} },
    ...overrides,
  };
}

/** The box of the antd select whose combobox is named `name` (its text is
 *  the shown value). */
export function selectBox(page: Page, name: string): Locator {
  return page.locator(".ant-select", { has: page.getByRole("combobox", { name, exact: true }) });
}

/** Opens an antd select by its combobox's name and returns the combobox (to
 *  type into). The shown value sits over the input and takes the click, and
 *  antd keeps the input read-only until the select is open, so this clicks
 *  the select box, as a user does. */
export async function openSelect(page: Page, name: string): Promise<Locator> {
  await selectBox(page, name).click();
  return page.getByRole("combobox", { name, exact: true });
}
