import type { Page } from "@playwright/test";
import { test, expect, mockAuthedBase } from "./fixtures";

/**
 * system-theme: Dark / Light / System, System the default and live, the right
 * theme from the first paint, a choice on every screen size. The config pins a
 * dark device; these tests set the device scheme themselves.
 */

const LIGHT_BG = "#f8f3e8";
const DARK_BG = "#0d0f1a";

const themeColor = (page: Page) =>
  page.locator('meta[name="theme-color"]').getAttribute("content");
const isDark = (page: Page) => page.evaluate(() => document.body.classList.contains("dark-theme"));

test.describe("on a light device", () => {
  test.use({ colorScheme: "light" });

  test("no saved theme: the first paint is already light, before the bundle runs", async ({ page }) => {
    // Without the app's bundle, only public/theme-boot.js can set the theme.
    await page.route("**/static/js/**", (route) => route.abort());
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    expect(await page.evaluate(() => document.documentElement.classList.contains("theme-light"))).toBe(true);
    expect(await page.evaluate(() => document.documentElement.style.colorScheme)).toBe("light");
    expect(await themeColor(page)).toBe(LIGHT_BG);
  });

  test("no saved theme: the page is light, and turns dark with the device without a reload", async ({ page }) => {
    let loads = 0;
    page.on("load", () => { loads += 1; });
    await page.goto("/login");
    await expect(page.getByRole("button", { name: "Sign In" })).toBeVisible();
    expect(await isDark(page)).toBe(false);
    expect(await themeColor(page)).toBe(LIGHT_BG);

    await page.emulateMedia({ colorScheme: "dark" });
    await expect.poll(() => isDark(page)).toBe(true);
    expect(await themeColor(page)).toBe(DARK_BG);
    expect(loads).toBe(1);
  });

  test("a saved Dark stays dark on a light device, from the first paint", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("cinedb_theme", JSON.stringify("dark")));
    await page.route("**/static/js/**", (route) => route.abort());
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    expect(await page.evaluate(() => document.documentElement.classList.contains("theme-dark"))).toBe(true);
    expect(await themeColor(page)).toBe(DARK_BG);

    await page.unroute("**/static/js/**");
    await page.goto("/login");
    await expect(page.getByRole("button", { name: "Sign In" })).toBeVisible();
    expect(await isDark(page)).toBe(true);
    await page.emulateMedia({ colorScheme: "light" });
    expect(await isDark(page)).toBe(true);
  });
});

test.describe("choosing the theme", () => {
  test.use({ colorScheme: "light" });

  test("phone: the More drawer offers Dark, Light and System", async ({ page, isMobile }) => {
    test.skip(!isMobile, "the bottom nav shows on phones");
    await mockAuthedBase(page);
    await page.goto("/lists");
    await page.getByRole("button", { name: "More navigation options" }).click();
    const group = page.getByLabel("Theme");
    await expect(group.getByRole("radio", { name: /System/ })).toBeChecked();
    expect(await isDark(page)).toBe(false);

    await group.getByText("Dark").click();
    await expect.poll(() => isDark(page)).toBe(true);
    expect(await page.evaluate(() => localStorage.getItem("cinedb_theme"))).toBe(JSON.stringify("dark"));
  });

  test("desktop: the sidebar's theme menu offers Dark, Light and System", async ({ page, isMobile }) => {
    test.skip(isMobile, "the sidebar is hidden on phones");
    await mockAuthedBase(page);
    await page.goto("/lists");
    const button = page.getByRole("button", { name: "Theme: System" });
    const tip = page.getByRole("tooltip", { name: "Theme: System" });
    await button.hover();
    await expect(tip).toBeVisible();
    await button.click();
    const menu = page.getByRole("menu", { name: "Theme" });
    // The tooltip hides while the menu is open, so it can't cover an item.
    await expect(menu).toBeVisible();
    await expect(tip).toBeHidden();
    await expect(menu.getByRole("menuitem")).toHaveText(["Dark", "Light", "System"]);
    await menu.getByRole("menuitem", { name: /Dark/ }).click();
    await expect.poll(() => isDark(page)).toBe(true);
    await expect(page.getByRole("button", { name: "Theme: Dark" })).toBeVisible();
  });
});
