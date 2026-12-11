import { test, expect, mockAuthedBase, paginated } from "./fixtures";
import type { FollowedPersonEntry } from "../src/api/userApi";

// follow-role-scopes: a follow's scope is changed from its Following card and
// shown once the server accepted it.

test("change a follow's scope on the Following page", async ({ page }) => {
  await mockAuthedBase(page);
  let greta: FollowedPersonEntry = {
    id: 1, personId: 7, name: "Greta Gerwig", profilePath: null, followedAt: "2026-10-01T10:00:00Z", scope: "all",
  };
  const patched: unknown[] = [];
  await page.route("**/api/followed-people/**", (route) => {
    const req = route.request();
    if (req.method() === "PATCH") {
      const body = req.postDataJSON() as { scope: FollowedPersonEntry["scope"] };
      patched.push(body);
      greta = { ...greta, scope: body.scope };
      return route.fulfill({ json: greta });
    }
    return route.fulfill({ json: paginated([greta]) });
  });
  await page.route("**/api/recommendations/followed-people/**", (route) => route.fulfill({ json: [] }));

  await page.goto("/following");
  const picker = page.getByRole("combobox", { name: "What counts from Greta Gerwig" });
  await expect(picker).toBeEnabled();
  // The select's input sits under the shown value, which takes the click:
  // open it through the select box itself, as a user does.
  await page.locator(".ant-select", { has: picker }).click();
  await page.getByRole("option", { name: "Directing & writing" }).click();

  await expect(page.getByText("Greta Gerwig: Directing & writing")).toBeVisible();
  expect(patched).toEqual([{ scope: "directing_writing" }]);
  await expect(page).toHaveURL("/following"); // the pick didn't open the person's page
});
