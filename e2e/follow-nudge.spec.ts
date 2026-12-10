import { test, expect, mockAuthedBase, paginated, movieDetail } from "./fixtures";
import type { FollowedPersonEntry } from "../src/api/userApi";
import type { RatingEntryDTO } from "../src/types/domain";

// follow-nudge: rating a movie 9 offers to follow its director, who is
// followed with the Directing & writing scope.

test("rate a movie 9, then follow its director from the offer", async ({ page }) => {
  await mockAuthedBase(page);
  await page.route("**/api/tmdb/movie/100**", (route) => route.fulfill({
    json: movieDetail({
      credits: {
        cast: [{ id: 287, name: "Brad Pitt", character: "Tyler", profile_path: null, order: 0 }],
        crew: [{ id: 7467, name: "David Fincher", job: "Director", department: "Directing", profile_path: null }],
      },
    }),
  }));
  await page.route("**/api/ratings/**", (route) => {
    const req = route.request();
    if (req.method() !== "POST") return route.fulfill({ json: paginated([]) });
    const body = req.postDataJSON() as { mediaId: number; mediaType: "movie"; title: string; userRating: number };
    const dto: RatingEntryDTO = { id: 1, ...body, review: "", ratedAt: "2026-12-10T10:00:00Z" };
    return route.fulfill({ status: 201, json: dto });
  });
  const follows: FollowedPersonEntry[] = [];
  const posted: Record<string, unknown>[] = [];
  await page.route("**/api/followed-people/**", (route) => {
    const req = route.request();
    if (req.method() === "POST") {
      const body = req.postDataJSON() as { personId: number; name: string; profilePath: string | null; scope: FollowedPersonEntry["scope"] };
      posted.push(body);
      const entry: FollowedPersonEntry = { id: follows.length + 1, ...body, followedAt: "2026-12-10T10:00:00Z" };
      follows.unshift(entry);
      return route.fulfill({ status: 201, json: entry });
    }
    return route.fulfill({ json: paginated(follows) });
  });

  await page.goto("/movie/100");
  await page.getByRole("button", { name: "Rate this movie" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.locator(".ant-rate li").nth(8).click();
  await expect(dialog.getByText("9 / 10")).toBeVisible();
  await dialog.getByRole("button", { name: "Save" }).click();

  await expect(page.getByText("Want more from the people behind it?")).toBeVisible();
  await page.getByRole("button", { name: "Follow David Fincher" }).click();
  await expect(page.getByRole("button", { name: "Follow David Fincher" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Follow Brad Pitt" })).toBeVisible();
  expect(posted).toEqual([{ personId: 7467, name: "David Fincher", profilePath: null, scope: "directing_writing" }]);
});
