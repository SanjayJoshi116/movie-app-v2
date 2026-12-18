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

test("Watched empty state: Import from IMDb rates and marks watched on the rating's day", async ({ page }) => {
  // imdb-import, with a small invented ratings export: one movie TMDB has,
  // one it doesn't, and an episode that is left out before any lookup.
  const store: { watched: WatchedEntryDTO[] } = { watched: [] };
  const sent: Record<string, unknown[]> = {};
  const finds: string[] = [];
  await page.route("**/api/tmdb/find/**", (route) => {
    const id = new URL(route.request().url()).pathname.match(/find\/(tt\d+)/)?.[1] ?? "";
    finds.push(id);
    const movie = { id: 550, title: "Fight Club", poster_path: "/p.jpg", vote_average: 8.4 };
    return route.fulfill({
      json: { movie_results: id === "tt0137523" ? [movie] : [], tv_results: [], person_results: [], tv_episode_results: [], tv_season_results: [] },
    });
  });
  for (const kind of ["watched", "ratings"] as const) {
    await page.route(`**/api/${kind}/**`, (route) => {
      const req = route.request();
      if (req.method() === "POST" && req.url().includes(`/${kind}/bulk/`)) {
        const entries = (req.postDataJSON() as { entries: { mediaId: number; mediaType: "movie" | "tv"; title: string; watchedAt?: string }[] }).entries;
        sent[kind] = entries;
        if (kind === "watched") {
          store.watched = entries.map((e, i) => ({
            id: i + 1, mediaId: e.mediaId, mediaType: e.mediaType, title: e.title, posterPath: "/p.jpg", voteAverage: 8,
            watchedAt: e.watchedAt ?? "", watchedTz: "UTC", originalLanguage: null, releaseYear: null,
            runtimeMinutes: null, platform: null,
          }));
        }
        return route.fulfill({ json: { added: entries.length, skipped: 0, ignored: 0, overLimit: 0 } });
      }
      return route.fulfill({ json: paginated(kind === "watched" ? store.watched : []) });
    });
  }

  await page.goto("/watched");
  await expect(page.getByText("Nothing marked as watched yet", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: /Import from IMDb/ }).click();

  const dialog = page.getByRole("dialog", { name: "Import from IMDb" });
  await dialog.getByLabel("IMDb export file").setInputFiles({
    name: "ratings.csv", mimeType: "text/csv",
    buffer: Buffer.from([
      "Const,Your Rating,Date Rated,Title,URL,Title Type,Year",
      "tt0137523,9,2019-05-04,Fight Club,https://www.imdb.com/title/tt0137523/,Movie,1999",
      "tt0000404,7,2019-05-05,A Lost Film,https://www.imdb.com/title/tt0000404/,Movie,1920",
      "tt2301451,10,2019-05-06,Ozymandias,https://www.imdb.com/title/tt2301451/,TV Episode,2013",
    ].join("\n")),
  });
  await expect(dialog.getByText("Left out: 1 episode.")).toBeVisible();
  await dialog.getByRole("checkbox", { name: "Also mark these titles as watched" }).check();
  await dialog.getByRole("button", { name: "Import 2 titles" }).click();

  await expect(dialog.getByText("Import finished")).toBeVisible();
  await expect(dialog.getByText("Ratings: 1 added, 0 already rated.")).toBeVisible();
  await expect(dialog.getByRole("link", { name: "A Lost Film" })).toBeVisible();
  expect(finds.sort()).toEqual(["tt0000404", "tt0137523"]);
  expect(sent.ratings).toEqual([expect.objectContaining({ mediaId: 550, mediaType: "movie", userRating: 9 })]);
  expect(sent.watched).toEqual([expect.objectContaining({ mediaId: 550, watchedAt: "2019-05-04T12:00:00Z", watchedTz: "UTC" })]);

  // The result step's own Close, not the modal's corner X (also named Close).
  await dialog.locator("button:not(.ant-modal-close)", { hasText: "Close" }).click();
  await expect(page.getByText("Watched (1)")).toBeVisible();
});
