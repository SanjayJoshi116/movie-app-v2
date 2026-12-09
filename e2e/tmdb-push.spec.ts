import { test, expect, mockAuthedBase, paginated } from "./fixtures";
import type { TmdbLibraryPage, TmdbPushResult } from "../src/api/userApi";
import type { RatingEntryDTO } from "../src/types/domain";

// tmdb-rating-push: Edit Profile offers to send the app's ratings to a
// connected TMDB account, and sends only what TMDB lacks or rates differently.

const rating = (id: number, userRating: number): RatingEntryDTO => ({
  id, mediaId: id, mediaType: "movie", title: `Title ${id}`, userRating, review: "", ratedAt: "2026-01-01T00:00:00Z",
});

test.beforeEach(async ({ page }) => {
  await mockAuthedBase(page);
  await page.route("**/api/ratings/**", (route) =>
    route.fulfill({ json: paginated([rating(1, 8), rating(2, 6), rating(3, 7)]) }));
  await page.route("**/api/tmdb/watch/providers/regions**", (route) => route.fulfill({ json: { results: [] } }));
});

async function openTmdbTab(page: import("@playwright/test").Page, isMobile: boolean) {
  await page.goto("/watchlist");
  if (isMobile) await page.getByRole("button", { name: "More navigation options" }).click();
  await page.getByRole("button", { name: "Edit profile" }).click();
  await page.getByRole("tab", { name: "Data & TMDB" }).click();
}

test("sends the ratings TMDB lacks or holds differently", async ({ page, isMobile }) => {
  await page.route("**/api/tmdb-auth/status/**", (r) => r.fulfill({ json: { connected: true, needsReconnect: false } }));
  await page.route("**/api/tmdb-auth/library/**", (route) => {
    const kind = new URL(route.request().url()).searchParams.get("kind");
    const items = kind === "rated_movies"
      ? [{ mediaId: 1, mediaType: "movie" as const, title: "Title 1", posterPath: null, voteAverage: 7, userRating: 8 },
        { mediaId: 2, mediaType: "movie" as const, title: "Title 2", posterPath: null, voteAverage: 7, userRating: 9 }]
      : [];
    return route.fulfill({ json: { page: 1, totalPages: 1, items } satisfies TmdbLibraryPage });
  });
  const sent: number[][] = [];
  await page.route("**/api/tmdb-auth/push-ratings/**", (route) => {
    const { items } = route.request().postDataJSON() as { items: { mediaId: number }[] };
    sent.push(items.map((i) => i.mediaId));
    return route.fulfill({ json: { sent: items.length, skipped: 0, failed: 0 } satisfies TmdbPushResult });
  });

  await openTmdbTab(page, isMobile);
  await page.getByRole("button", { name: "Send my ratings to TMDB" }).click();
  await page.getByRole("button", { name: "Check my TMDB ratings" }).click();
  await page.getByRole("button", { name: "Send 2 ratings" }).click();

  await expect(page.getByText("Ratings sent to TMDB: 2 sent.")).toBeVisible();
  expect(sent).toEqual([[2, 3]]);
});

test("a connection that needs reconnecting offers no push", async ({ page, isMobile }) => {
  await page.route("**/api/tmdb-auth/status/**", (r) => r.fulfill({ json: { connected: true, needsReconnect: true } }));
  await openTmdbTab(page, isMobile);
  await expect(page.getByRole("button", { name: "Reconnect TMDB" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Send my ratings to TMDB" })).toHaveCount(0);
});
