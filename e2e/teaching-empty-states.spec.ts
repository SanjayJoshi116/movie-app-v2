import { test, expect, mockAuthedBase, paginated } from "./fixtures";
import type { WatchedEntryDTO } from "../src/types/domain";

// teaching-empty-states: an empty Watched page offers an import, which fills
// the page in place; the actions wrap on a phone.

test.beforeEach(async ({ page }) => {
  await mockAuthedBase(page);
});

test("Watched empty state: Import from CSV lists the imported titles", async ({ page }) => {
  let stored: WatchedEntryDTO[] = [];
  await page.route("**/api/watched/**", (route) => {
    const req = route.request();
    if (req.method() === "POST" && req.url().includes("/watched/bulk/")) {
      const entries = (req.postDataJSON() as { entries: { mediaId: number; mediaType: "movie" | "tv"; title: string }[] }).entries;
      stored = entries.map((e, i) => ({
        id: i + 1, mediaId: e.mediaId, mediaType: e.mediaType, title: e.title, posterPath: "/p.jpg", voteAverage: 8,
        watchedAt: "2026-01-01T12:00:00Z", watchedTz: "", originalLanguage: null, releaseYear: null,
        runtimeMinutes: null, platform: null,
      }));
      return route.fulfill({ json: { added: entries.length, skipped: 0, ignored: 0, overLimit: 0 } });
    }
    return route.fulfill({ json: paginated(stored) });
  });

  await page.goto("/watched");
  await expect(page.getByText("Nothing marked as watched yet", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: /Import from TMDB/ })).toHaveCount(0);
  await page.getByRole("button", { name: /Import from CSV/ }).click();

  const dialog = page.locator(".ant-modal").filter({ hasText: "Import Watched from CSV" });
  await dialog.locator('input[type="file"]').setInputFiles({
    name: "watched.csv", mimeType: "text/csv",
    buffer: Buffer.from("title,type,tmdb_id,vote_average,poster_path\nFight Club,movie,550,8.4,/p.jpg\n"),
  });
  await dialog.getByRole("button", { name: "Import 1 entry" }).click();
  await expect(page.locator(".ant-message").getByText(/Import complete: 1 added/)).toBeVisible();
  await expect(page.getByText("Watched (1)")).toBeVisible();
});

test("the empty state's actions wrap on a phone", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phone layout only");
  await page.route("**/api/tmdb-auth/status/**", (route) =>
    route.fulfill({ json: { connected: true, needsReconnect: false } })
  );
  await page.goto("/watchlist");
  await expect(page.getByRole("button", { name: /Import from TMDB/ })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
});
