import type { Page } from "@playwright/test";
import { test, expect, mockAuthedBase, tvDetail } from "./fixtures";
import type { NewReleaseNotification } from "../src/api/userApi";

const item = (id: number, title: string, isUnread: boolean) =>
  ({
    kind: "release", id, type: "movie", title, posterPath: null, releaseDate: "2026-10-01",
    personName: "Greta Gerwig", role: "Director", isUnread,
  }) satisfies NewReleaseNotification;

const ITEMS = [item(1, "Unread One", true), item(2, "Unread Two", true), item(3, "Already Seen", false)];

/** Overrides the base fixture's empty poll; records polls and mark-seen calls. */
async function mockNotifications(page: Page) {
  const calls = { polls: 0, markSeen: 0 };
  await page.route("**/api/notifications/new-releases/**", (route) => {
    calls.polls += 1;
    return route.fulfill({ json: { items: ITEMS, unreadCount: 2 } });
  });
  await page.route("**/api/notifications/mark-seen/**", (route) => {
    calls.markSeen += 1;
    return route.fulfill({ status: 204, body: "" });
  });
  return calls;
}

const bell = (page: Page) => page.locator('button[aria-label="Notifications"]:visible');
const popup = (page: Page) => page.locator(".ant-dropdown:not(.ant-dropdown-hidden)");
const weight = (page: Page, title: string) =>
  popup(page).getByText(title, { exact: true }).evaluate((el) => getComputedStyle(el).fontWeight);

test.beforeEach(async ({ page }) => {
  await mockAuthedBase(page);
});

test("sidebar and bottom-nav bells show the same count from one shared poll", async ({ page }) => {
  const calls = await mockNotifications(page);
  await page.goto("/watchlist");
  // Both bells are mounted at every width (CSS hides one), so both badges exist.
  const badges = page.locator('.ant-badge:has(button[aria-label="Notifications"]) .ant-badge-count');
  await expect(badges).toHaveCount(2);
  await expect(badges.nth(0)).toHaveAttribute("title", "2");
  await expect(badges.nth(1)).toHaveAttribute("title", "2");
  // One poller for both bells: exactly one mount-time poll. (StrictMode's
  // replay doesn't add one: the provider mounts before AuthProvider has set
  // the user, so its first real poll runs once, when that flips.) One poller
  // per bell would make 2.
  await page.waitForLoadState("networkidle");
  expect(calls.polls).toBe(1);
});

test("unread items stay marked while open; closing marks them seen", async ({ page }) => {
  const calls = await mockNotifications(page);
  await page.goto("/watchlist");
  await expect(page.locator('.ant-badge-count[title="2"]').first()).toBeAttached();

  await bell(page).click();
  await expect(popup(page).getByText("Unread One", { exact: true })).toBeVisible();
  expect(await weight(page, "Unread One")).toBe("700");
  expect(await weight(page, "Unread Two")).toBe("700");
  expect(await weight(page, "Already Seen")).toBe("400");
  expect(calls.markSeen).toBe(0); // not while the user is still reading

  await page.keyboard.press("Escape");
  await expect(popup(page)).toHaveCount(0);
  await expect.poll(() => calls.markSeen).toBe(1);
  await expect(page.locator(".ant-badge-count")).toHaveCount(0);

  // Reopened: nothing is shown as unread any more.
  await bell(page).click();
  await expect(popup(page).getByText("Unread One", { exact: true })).toBeVisible();
  expect(await weight(page, "Unread One")).toBe("400");
});

test("each notification item is a link to its title", async ({ page }) => {
  await mockNotifications(page);
  await page.route("**/api/tmdb/movie/1**", (route) => route.fulfill({ json: { id: 1, title: "Unread One" } }));
  await page.goto("/watchlist");
  await bell(page).click();
  const link = popup(page).getByRole("link", { name: /Unread One/ });
  await expect(link).toHaveAttribute("href", "/movie/1");
  // A plain click (or Enter) stays in the SPA, closes the popup and opens the title.
  await link.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/movie/1");
});

test("a season item opens the show on that season", async ({ page }) => {
  const season = {
    kind: "season", id: 200, type: "tv", title: "Show 1", posterPath: null, releaseDate: "2027-01-15",
    personName: "", role: "", season: 4, isUnread: true,
  } satisfies NewReleaseNotification;
  await page.route("**/api/notifications/new-releases/**", (route) =>
    route.fulfill({ json: { items: [season], unreadCount: 1 } }));
  await page.route("**/api/notifications/mark-seen/**", (route) => route.fulfill({ status: 204, body: "" }));
  await page.route("**/api/episode-progress/**", (route) => route.fulfill({ json: null }));
  await page.route("**/api/tmdb/tv/200**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const n = path.match(/\/season\/(\d+)/)?.[1];
    if (n) {
      return route.fulfill({ json: {
        id: Number(n), name: `Season ${n}`, season_number: Number(n), poster_path: null, air_date: null,
        episodes: [{ id: 1, episode_number: 1, name: `S${n} premiere`, overview: "", air_date: null, runtime: null, still_path: null, vote_average: 0 }],
      } });
    }
    return route.fulfill({ json: tvDetail({
      number_of_seasons: 4,
      seasons: [1, 2, 3, 4].map((s) => ({ id: s, name: `Season ${s}`, season_number: s, episode_count: 1, poster_path: null, air_date: null })),
    }) });
  });

  await page.goto("/watchlist");
  await bell(page).click();
  const link = popup(page).getByRole("link", { name: /Show 1/ });
  await expect(link).toHaveAttribute("href", "/tv/200?season=4");
  await expect(link).toContainText("Season 4 starts 15-01-2027");
  await link.click();
  await expect(page).toHaveURL("/tv/200?season=4");
  await expect(page.getByText("Season 4 (1 eps)")).toBeVisible();
});

test("Not interested hides an item once the server accepts, and Undo unmutes it", async ({ page }) => {
  let polls = 0;
  let muted = false;
  const sent: { method: string; url: string; body: unknown }[] = [];
  await page.route("**/api/notifications/new-releases/**", (route) => {
    polls += 1;
    const items = muted ? ITEMS.filter((i) => i.id !== 1) : ITEMS;
    return route.fulfill({ json: { items, unreadCount: items.filter((i) => i.isUnread).length } });
  });
  await page.route("**/api/notifications/mark-seen/**", (route) => route.fulfill({ status: 204, body: "" }));
  await page.route("**/api/notifications/muted/**", (route) => {
    const req = route.request();
    sent.push({ method: req.method(), url: req.url(), body: req.postDataJSON?.() ?? null });
    if (req.method() === "POST") {
      muted = true;
      return route.fulfill({ status: 201, json: { id: 1, mediaId: 1, mediaType: "movie", title: "Unread One", mutedAt: "2026-12-10T10:00:00Z" } });
    }
    if (req.method() === "DELETE") {
      muted = false;
      return route.fulfill({ status: 204, body: "" });
    }
    return route.fulfill({ json: { count: 0, next: null, previous: null, results: [] } });
  });

  await page.goto("/watchlist");
  await bell(page).click();
  await popup(page).getByRole("button", { name: "Not interested: Unread One" }).click();
  await expect(popup(page).getByText("Unread One", { exact: true })).toHaveCount(0);
  expect(sent[0]).toMatchObject({ method: "POST", body: { mediaId: 1, mediaType: "movie", title: "Unread One" } });
  await expect.poll(() => polls).toBeGreaterThan(1); // the mute refreshed the bell

  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => sent.some((s) => s.method === "DELETE" && s.url.includes("/notifications/muted/movie/1/"))).toBe(true);
  // The toast sits outside the popup, so clicking it closed the popup.
  await expect(popup(page)).toHaveCount(0);
  await bell(page).click();
  await expect(popup(page).getByText("Unread One", { exact: true })).toBeVisible();
});
