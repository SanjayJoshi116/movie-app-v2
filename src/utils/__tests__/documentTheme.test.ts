import {
  applyDocumentTheme, readStoredTheme, readStoredThemePreference, resolveTheme, THEME_STORAGE_KEY,
} from "../documentTheme";
import { darkThemeConfig, lightThemeConfig } from "../../theme/antdTheme";

// fix-shell-sweep-f5 (theme-readability): the saved theme is on the page
// before React renders, and the browser's own UI follows it.

let meta: HTMLMetaElement;
beforeEach(() => {
  meta = document.createElement("meta");
  meta.name = "theme-color";
  meta.content = "#000000";
  document.head.appendChild(meta);
});
afterEach(() => {
  meta.remove();
  document.body.classList.remove("dark-theme");
  document.documentElement.classList.remove("theme-light", "theme-dark");
  document.documentElement.style.colorScheme = "";
  localStorage.removeItem(THEME_STORAGE_KEY);
});

it.each([
  ["dark", true, darkThemeConfig.token?.colorBgLayout],
  ["light", false, lightThemeConfig.token?.colorBgLayout],
] as const)("puts the page and browser UI in the %s theme", (theme, darkClass, background) => {
  applyDocumentTheme(theme);
  expect(document.body.classList.contains("dark-theme")).toBe(darkClass);
  expect(document.documentElement.style.colorScheme).toBe(theme);
  expect(meta.content).toBe(background);
  // The first-paint class theme-boot.js set follows too (system-theme).
  expect(document.documentElement.classList.contains("theme-light")).toBe(theme === "light");
  expect(document.documentElement.classList.contains("theme-dark")).toBe(theme === "dark");
});

it("switches back and forth", () => {
  applyDocumentTheme("light");
  applyDocumentTheme("dark");
  expect(document.body.classList.contains("dark-theme")).toBe(true);
  expect(document.documentElement.style.colorScheme).toBe("dark");
});

describe("readStoredTheme", () => {
  it("reads the JSON value useLocalStorage writes", () => {
    localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify("light"));
    expect(readStoredTheme()).toBe("light");
  });

  it.each([
    ["missing", null],
    ["a bare string (not JSON)", "light"],
    ["an unknown value", JSON.stringify("sepia")],
  ])("falls back to dark when %s", (_label, raw) => {
    if (raw !== null) localStorage.setItem(THEME_STORAGE_KEY, raw);
    expect(readStoredTheme()).toBe("dark");
  });
});

describe("readStoredThemePreference and resolveTheme (system-theme)", () => {
  it.each([
    ["missing", null, "system"],
    ["dark", JSON.stringify("dark"), "dark"],
    ["light", JSON.stringify("light"), "light"],
    ["system", JSON.stringify("system"), "system"],
    ["a bare string (not JSON)", "light", "system"],
    ["an unknown value", JSON.stringify("sepia"), "system"],
  ])("reads %s as its preference", (_label, raw, expected) => {
    if (raw !== null) localStorage.setItem(THEME_STORAGE_KEY, raw);
    expect(readStoredThemePreference()).toBe(expected);
  });

  it("System follows the device; a saved choice wins over it", () => {
    expect(resolveTheme("system", true)).toBe("light");
    expect(resolveTheme("system", false)).toBe("dark");
    expect(resolveTheme("dark", true)).toBe("dark");
    expect(resolveTheme("light", false)).toBe("light");
  });

  it("without matchMedia (jsdom), System is dark", () => {
    expect(resolveTheme("system")).toBe("dark");
  });
});
