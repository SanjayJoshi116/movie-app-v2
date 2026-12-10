import { test, expect, mockAuthedBase } from "./fixtures";
import type { PersonalizedRecSection } from "../src/api/userApi";
import type { DismissedRecommendationDTO } from "../src/types/domain";

// dismiss-recommendations: Don't recommend hides a For You card once the
// server accepted it, and the toast's Undo brings it back.

const SECTION = {
  key: "because-movie-550", label: "Because you watched Fight Club",
  items: [
    { id: 807, type: "movie", title: "Se7en", posterPath: null, voteAverage: 8.4 },
    { id: 1949, type: "movie", title: "Zodiac", posterPath: null, voteAverage: 7.5 },
  ],
} satisfies PersonalizedRecSection;

test("dismiss a recommendation and undo it", async ({ page }) => {
  await mockAuthedBase(page);
  await page.route("**/api/recommendations/for-you/**", (route) =>
    route.fulfill({ json: { seedCount: 1, status: "ready", sections: [SECTION] } }));
  await page.route("**/api/recommendations/personalized/**", (route) =>
    route.fulfill({ json: { seedCount: 1, status: "ready", sections: [] } }));
  await page.route("**/api/recommendations/followed-people/**", (route) => route.fulfill({ json: [] }));
  const calls: string[] = [];
  await page.route("**/api/recommendations/dismissed/**", (route) => {
    const req = route.request();
    calls.push(`${req.method()} ${new URL(req.url()).pathname}`);
    if (req.method() === "POST") {
      return route.fulfill({ status: 201, json: {
        id: 1, mediaId: 807, mediaType: "movie", title: "Se7en", dismissedAt: "2026-12-10T10:00:00Z",
      } satisfies DismissedRecommendationDTO });
    }
    return route.fulfill({ status: 204 });
  });

  await page.goto("/recommendations");
  await expect(page.getByText("Se7en")).toBeVisible();
  await page.getByRole("button", { name: "Don't recommend: Se7en" }).click();
  await expect(page.getByText("Won't be recommended: Se7en")).toBeVisible();
  await expect(page.getByRole("button", { name: "Details for Se7en" })).toHaveCount(0);
  await expect(page.getByText("Zodiac")).toBeVisible();

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("button", { name: "Details for Se7en" })).toBeVisible();
  expect(calls).toEqual(["POST /api/recommendations/dismissed/", "DELETE /api/recommendations/dismissed/movie/807/"]);
});
