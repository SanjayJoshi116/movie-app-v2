import { test, expect, mockAuthedBase, movieDetail, paginated } from "./fixtures";
import type { BulkImportEntry } from "../src/api/userApi";
import type { BulkImportResponseDTO, WatchlistEntryDTO } from "../src/types/domain";

// library-bulk-actions: select several Watchlist titles, then remove them or
// mark them watched in one go.

const entry = (n: number): WatchlistEntryDTO => ({
  id: n, mediaId: 500 + n, mediaType: "movie", title: `Title ${n}`, posterPath: null, voteAverage: 7,
  pinnedAt: null, note: "", addedAt: new Date(Date.UTC(2026, 0, 10) - n * 60_000).toISOString(),
});
const ENTRIES = [1, 2, 3, 4, 5, 6].map(entry);

test.beforeEach(async ({ page }) => {
  await mockAuthedBase(page);
});

test("shift-click selects a range, and Remove sends one request for it", async ({ page }) => {
  let rows = [...ENTRIES];
  const removed: unknown[] = [];
  await page.route("**/api/watchlist/**", async (route) => {
    const req = route.request();
    if (req.method() === "POST" && req.url().includes("/bulk-remove/")) {
      const { items } = req.postDataJSON() as { items: { mediaId: number }[] };
      removed.push(items);
      rows = rows.filter((r) => !items.some((i) => i.mediaId === r.mediaId));
      return route.fulfill({ json: { removed: items.length } });
    }
    return route.fulfill({ json: paginated(rows) });
  });
  await page.goto("/watchlist");
  await page.getByRole("button", { name: "Select", exact: true }).click();

  await page.getByRole("checkbox", { name: "Select Title 2" }).click();
  await page.getByRole("checkbox", { name: "Select Title 5" }).click({ modifiers: ["Shift"] });
  await expect(page.getByText("4 selected")).toBeVisible();

  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await page.getByText("Remove 4 titles from your watchlist?").waitFor();
  await page.locator(".ant-popconfirm").getByRole("button", { name: "Remove" }).click();

  await expect(page.getByText("4 removed from your watchlist.")).toBeVisible();
  expect(removed).toEqual([[502, 503, 504, 505].map((mediaId) => ({ mediaId, mediaType: "movie" }))]);
  await expect(page.getByText("Title 1")).toBeVisible();
  await expect(page.getByText("Title 3")).toHaveCount(0);
  // Back out of select mode.
  await expect(page.getByRole("button", { name: "Select", exact: true })).toBeVisible();
});

test("Escape leaves select mode and clears the selection", async ({ page }) => {
  await page.route("**/api/watchlist/**", (route) => route.fulfill({ json: paginated(ENTRIES) }));
  await page.goto("/watchlist");
  await page.getByRole("button", { name: "Select", exact: true }).click();
  await page.getByRole("button", { name: "Select all on this page" }).click();
  await expect(page.getByText("6 selected")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("checkbox", { name: "Select Title 1" })).toHaveCount(0);
});

test("Mark watched looks up runtimes and writes the selection in one request", async ({ page }) => {
  await page.route("**/api/watchlist/**", (route) => route.fulfill({ json: paginated(ENTRIES.slice(0, 2)) }));
  await page.route("**/api/tmdb/movie/**", (route) => route.fulfill({ json: movieDetail({ runtime: 95 }) }));
  const sent: BulkImportEntry[][] = [];
  await page.route("**/api/watched/**", (route) => {
    const req = route.request();
    if (req.method() === "POST" && req.url().includes("/watched/bulk/")) {
      sent.push((req.postDataJSON() as { entries: BulkImportEntry[] }).entries);
      return route.fulfill({ json: { added: 2, skipped: 0, ignored: 0, overLimit: 0 } satisfies BulkImportResponseDTO });
    }
    return route.fulfill({ json: paginated([]) });
  });
  await page.goto("/watchlist");
  await page.getByRole("button", { name: "Select", exact: true }).click();
  await page.getByRole("button", { name: "Select all on this page" }).click();
  await page.getByRole("button", { name: "Mark watched" }).click();
  await page.getByRole("button", { name: "Mark 2 titles watched" }).click();

  await expect(page.getByText("2 marked watched.")).toBeVisible();
  expect(sent).toHaveLength(1);
  expect(sent[0]!.map((e) => [e.mediaId, e.runtimeMinutes, e.platform])).toEqual([[501, 95, null], [502, 95, null]]);
});
