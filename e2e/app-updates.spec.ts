import { test, expect } from "./fixtures";

/**
 * deploy-safe-tabs: a tab running an older bundle than the server recovers
 * once when its page chunk is gone, and is told when a newer version is served.
 */

test("a missing page chunk reloads once, then shows the route's error state", async ({ page }) => {
  let loads = 0;
  page.on("load", () => { loads += 1; });

  await page.goto("/login");
  await expect(page.getByRole("link", { name: "Forgot password?" })).toBeVisible();
  expect(loads).toBe(1);

  // The deploy removed this page's chunk: /static/ answers 404 for it.
  await page.route("**/static/js/*ForgotPasswordPage*", (route) => route.fulfill({ status: 404, body: "" }));
  await page.getByRole("link", { name: "Forgot password?" }).click();

  // One automatic reload, at the page's own address...
  await expect(page).toHaveURL(/\/forgot-password$/);
  // ...then the chunk still fails, so the boundary shows instead of a second reload.
  await expect(page.getByText("Something went wrong")).toBeVisible();
  await expect(page.getByRole("button", { name: "Refresh" })).toBeVisible();
  expect(loads).toBe(2);
  expect(await page.evaluate(() => sessionStorage.getItem("cinedb_chunk_reload"))).not.toBeNull();
});

test("a newer served version shows the notice, and Reload loads it", async ({ page }) => {
  await page.clock.install();
  await page.goto("/login");
  await expect(page.getByRole("link", { name: "Forgot password?" })).toBeVisible();

  let checks = 0;
  // The served index.html now names a different main script.
  await page.route(
    (url) => url.pathname === "/",
    (route) => {
      checks += 1;
      return route.fulfill({
        contentType: "text/html",
        body: '<!doctype html><html><head><script defer src="/static/js/main.0123abcd.js"></script></head><body><div id="root"></div></body></html>',
      });
    },
  );

  // Coming back before 10 minutes checks nothing.
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.clock.fastForward("09:00");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  expect(checks).toBe(0);

  await page.clock.fastForward("01:01");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  const notice = page.getByText("A new version of CINE DB is available.");
  await expect(notice).toBeVisible();
  expect(checks).toBe(1);

  const reloaded = page.waitForEvent("load");
  await page.getByRole("button", { name: "Reload" }).click();
  await reloaded;
  await expect(page).toHaveURL(/\/login$/);
  await expect(notice).toBeHidden();
});
