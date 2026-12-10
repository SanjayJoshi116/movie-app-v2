import { test, expect, mockAuthedBase } from "./fixtures";
import type { PersonalizedRecSection } from "../src/api/userApi";

// rotate-rec-sections: a section with more than 12 titles shows 12 at a time,
// and "Show others" moves to the rest, then back to the first.

const SECTION = {
  key: "genre-18", label: "Your Taste: Drama",
  items: Array.from({ length: 20 }, (_, i) => ({
    id: 100 + i, type: "movie" as const, title: `Drama ${i + 1}`, posterPath: null, voteAverage: 7,
  })),
} satisfies PersonalizedRecSection;

test("Show others rotates a long section", async ({ page }) => {
  await mockAuthedBase(page);
  await page.route("**/api/recommendations/for-you/**", (route) =>
    route.fulfill({ json: { seedCount: 1, status: "ready", sections: [SECTION] } }));
  await page.route("**/api/recommendations/personalized/**", (route) =>
    route.fulfill({ json: { seedCount: 1, status: "ready", sections: [] } }));
  await page.route("**/api/recommendations/followed-people/**", (route) => route.fulfill({ json: [] }));

  await page.goto("/recommendations");
  const details = page.getByRole("button", { name: /^Details for Drama / });
  await expect(details).toHaveCount(12);
  await expect(page.getByRole("button", { name: "Details for Drama 1", exact: true })).toBeVisible();

  const showOthers = page.getByRole("button", { name: "Show others: Your Taste: Drama" });
  await showOthers.click();
  await expect(details).toHaveCount(8);
  await expect(page.getByRole("button", { name: "Details for Drama 20" })).toBeVisible();

  await showOthers.click();
  await expect(details).toHaveCount(12);
  await expect(page.getByRole("button", { name: "Details for Drama 1", exact: true })).toBeVisible();
});
