import { test, expect, mockAuthedBase, paginated } from "./fixtures";
import type { RatingEntryDTO } from "../src/types/domain";

// ratings-page: every rating listed under Watched, searchable by review,
// edited and deleted in place.

const DUNE = {
  id: 11, mediaId: 438631, mediaType: "movie", title: "Dune", userRating: 9,
  review: "", ratedAt: "2026-11-02T10:00:00Z",
} satisfies RatingEntryDTO;
const HEAT = {
  id: 12, mediaId: 949, mediaType: "movie", title: "Heat", userRating: 7,
  review: "The diner scene carries the whole film.", ratedAt: "2026-11-01T10:00:00Z",
} satisfies RatingEntryDTO;

test.beforeEach(async ({ page }) => {
  await mockAuthedBase(page);
});

test("lists, searches by review, edits and deletes ratings", async ({ page }) => {
  let stored: RatingEntryDTO[] = [DUNE, HEAT];
  const posts: Record<string, unknown>[] = [];
  const deletes: string[] = [];
  await page.route("**/api/ratings/**", (route) => {
    const req = route.request();
    if (req.method() === "POST") {
      const body = req.postDataJSON() as { mediaId: number; userRating: number; review: string };
      posts.push(body);
      const prev = stored.find((r) => r.mediaId === body.mediaId)!;
      const next = { ...prev, userRating: body.userRating, review: body.review };
      stored = stored.map((r) => (r.mediaId === body.mediaId ? next : r));
      return route.fulfill({ status: 200, json: next });
    }
    if (req.method() === "DELETE") {
      deletes.push(new URL(req.url()).pathname);
      stored = stored.filter((r) => `/api/ratings/${r.id}/` !== new URL(req.url()).pathname);
      return route.fulfill({ status: 204, body: "" });
    }
    return route.fulfill({ json: paginated(stored) });
  });

  await page.goto("/watched");
  await page.getByRole("link", { name: "Ratings (2)" }).click();
  await expect(page).toHaveURL(/\/watched\/ratings$/);
  await expect(page).toHaveTitle(/Ratings/);
  await expect(page.getByRole("link", { name: "Dune" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Heat" })).toBeVisible();

  const search = page.locator("#ratings-search");
  await search.fill("diner scene");
  await expect(page.getByRole("link", { name: "Dune" })).toBeHidden();
  await expect(page.getByRole("link", { name: "Heat" })).toBeVisible();
  await search.fill("");

  await page.getByRole("button", { name: "Edit rating: Heat" }).click();
  const dialog = page.locator(".ant-modal");
  await dialog.locator(".ant-rate-star").nth(7).click();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  expect(posts).toEqual([expect.objectContaining({ mediaId: 949, userRating: 8 })]);
  await expect(page.getByLabel("Your score 8 of 10")).toBeVisible();

  await page.getByRole("button", { name: "Delete rating: Dune" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("link", { name: "Dune" })).toBeHidden();
  expect(deletes).toEqual(["/api/ratings/11/"]);
});

test("the page fits a phone without sideways scrolling", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phone layout only");
  const long = {
    ...HEAT, id: 13, mediaId: 1, title: "A very long title that keeps going well past the width of a phone screen",
    review: "A".repeat(400),
  } satisfies RatingEntryDTO;
  await page.route("**/api/ratings/**", (route) => route.fulfill({ json: paginated([DUNE, HEAT, long]) }));
  await page.goto("/watched/ratings");
  await expect(page.getByRole("link", { name: "Heat" })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
});
