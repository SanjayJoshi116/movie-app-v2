import type { Page } from "@playwright/test";
import { test, expect, mockAuthedBase, paginated } from "./fixtures";
import type { NewReleaseNotification } from "../src/api/userApi";
import type { FollowedCompanyDTO } from "../src/types/domain";

// follow-studios: follow from a company page, unfollow from Following, and the
// bell's "From <studio>" item.

const A24 = {
  id: 1, companyId: 41077, name: "A24", logoPath: null, followedAt: "2026-10-01T10:00:00Z",
} satisfies FollowedCompanyDTO;

/** A server-side list of follows the POST and DELETE change. */
async function mockFollows(page: Page, initial: FollowedCompanyDTO[]) {
  let rows = [...initial];
  await page.route("**/api/followed-companies/**", (route) => {
    const req = route.request();
    if (req.method() === "POST") {
      const body = req.postDataJSON() as { companyId: number; name: string; logoPath: string | null };
      const row = { id: rows.length + 1, ...body, followedAt: "2026-10-02T10:00:00Z" };
      rows = [row, ...rows.filter((r) => r.companyId !== body.companyId)];
      return route.fulfill({ status: 201, json: row });
    }
    if (req.method() === "DELETE") {
      const id = Number(new URL(req.url()).pathname.split("/").filter(Boolean).pop());
      rows = rows.filter((r) => r.companyId !== id);
      return route.fulfill({ status: 204, body: "" });
    }
    return route.fulfill({ json: paginated(rows) });
  });
}

test.beforeEach(async ({ page }) => {
  await mockAuthedBase(page);
  await page.route("**/api/tmdb/company/41077**", (route) => route.fulfill({ json: { id: 41077, name: "A24", logo_path: null } }));
  await page.route("**/api/tmdb/discover/**", (route) => route.fulfill({ json: { results: [], page: 1, total_pages: 1, total_results: 0 } }));
});

test("follow from the company page, then unfollow from Following", async ({ page }) => {
  await mockFollows(page, []);
  await page.goto("/company/41077");
  await page.getByRole("button", { name: /(^| )Follow$/ }).click();
  await expect(page.getByRole("button", { name: "Following" })).toBeVisible();

  await page.goto("/following");
  const studios = page.getByRole("region", { name: /Studios/ });
  await expect(studios.getByRole("link", { name: "A24" })).toHaveAttribute("href", "/company/41077");
  await studios.getByRole("button", { name: "Unfollow A24" }).click();
  await expect(studios.getByText(/No studios yet/)).toBeVisible();
});

test("the bell names the studio a release is from", async ({ page }) => {
  await mockFollows(page, [A24]);
  const release = {
    kind: "release", id: 70, type: "movie", title: "Studio Film", posterPath: null, releaseDate: "2026-10-01",
    personName: "", role: "", studioName: "A24", isUnread: true,
  } satisfies NewReleaseNotification;
  await page.route("**/api/notifications/new-releases/**", (route) =>
    route.fulfill({ json: { items: [release], unreadCount: 1 } }));
  await page.goto("/watchlist");
  await page.locator('button[aria-label="Notifications"]:visible').click();
  const popup = page.locator(".ant-dropdown:not(.ant-dropdown-hidden)");
  await expect(popup.getByRole("link", { name: /Studio Film/ })).toContainText("From A24");
});
