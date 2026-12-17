import { test, expect, mockAuthedBase, paginated } from "./fixtures";
import type { WatchlistEntryDTO } from "../src/types/domain";

// watchlist-pins: a pinned title moves to the Pinned band and stays there
// whatever the sort.

const entry = (id: number, title: string, addedAt: string): WatchlistEntryDTO => ({
  id, mediaId: 500 + id, mediaType: "movie", title, posterPath: null, voteAverage: 7, pinnedAt: null, addedAt, note: "",
});

test("pins a title into the band, which keeps it across sorts", async ({ page }) => {
  await mockAuthedBase(page);
  const entries = [
    entry(1, "Zodiac", "2026-01-03T00:00:00Z"),
    entry(2, "Alien", "2026-01-02T00:00:00Z"),
    entry(3, "Brazil", "2026-01-01T00:00:00Z"),
  ];
  const patches: unknown[] = [];
  await page.route("**/api/watchlist/**", (route) => {
    const req = route.request();
    if (req.method() === "PATCH") {
      const id = Number(new URL(req.url()).pathname.split("/").filter(Boolean).pop());
      const body = req.postDataJSON() as { pinned: boolean };
      patches.push({ id, ...body });
      const row = entries.find((e) => e.id === id)!;
      row.pinnedAt = body.pinned ? new Date().toISOString() : null;
      return route.fulfill({ json: row });
    }
    return route.fulfill({ json: paginated(entries) });
  });

  await page.goto("/watchlist");
  await page.getByRole("button", { name: "Pin: Zodiac" }).click();

  const band = page.getByRole("region", { name: "Pinned" });
  await expect(band.getByText("Zodiac")).toBeVisible();
  await expect(band.getByRole("button", { name: "Unpin: Zodiac" })).toBeVisible();
  expect(patches).toEqual([{ id: 1, pinned: true }]);

  // Sorted by title, Zodiac would come last; it stays pinned on top.
  await page.locator(".ant-select").filter({ hasText: "Added (newest)" }).click();
  await page.getByTitle("Title A–Z").click();
  await expect(band.getByText("Zodiac")).toBeVisible();
  await expect(band.getByText("Alien")).toHaveCount(0);
});
