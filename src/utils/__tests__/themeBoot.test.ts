import fs from "fs";
import path from "path";
import {
  readStoredThemePreference, resolveTheme, THEME_STORAGE_KEY,
} from "../documentTheme";
import { darkThemeConfig, lightThemeConfig } from "../../theme/antdTheme";

// system-theme: public/theme-boot.js restates documentTheme's rules in ES5
// for the first paint; these tests keep the two copies equal.

const ROOT = path.resolve(__dirname, "../../..");
const BOOT = fs.readFileSync(path.join(ROOT, "public/theme-boot.js"), "utf8");
const INDEX_CSS = fs.readFileSync(path.join(ROOT, "src/index.css"), "utf8");

let meta: HTMLMetaElement;
const realMatchMedia = window.matchMedia;

function setDevice(prefersLight: boolean | null) {
  if (prefersLight === null) {
    // jsdom has no matchMedia: the boot script and resolveTheme fall back to dark.
    (window as unknown as { matchMedia?: unknown }).matchMedia = undefined;
    return;
  }
  window.matchMedia = ((query: string) => ({
    matches: query === "(prefers-color-scheme: light)" ? prefersLight : false,
    media: query,
  })) as unknown as typeof window.matchMedia;
}

function runBoot() {
  // eslint-disable-next-line no-new-func
  new Function(BOOT)();
}

beforeEach(() => {
  meta = document.createElement("meta");
  meta.name = "theme-color";
  meta.content = "#000000";
  document.head.appendChild(meta);
});

afterEach(() => {
  meta.remove();
  document.documentElement.className = "";
  document.documentElement.style.colorScheme = "";
  localStorage.removeItem(THEME_STORAGE_KEY);
  window.matchMedia = realMatchMedia;
});

const STORED: [string, string | null][] = [
  ["none", null],
  ["dark", JSON.stringify("dark")],
  ["light", JSON.stringify("light")],
  ["system", JSON.stringify("system")],
  ["garbage", "not json"],
  ["an unknown value", JSON.stringify("sepia")],
];

describe.each([
  ["a light device", true],
  ["a dark device", false],
  ["no matchMedia", null],
] as const)("on %s", (_device, prefersLight) => {
  it.each(STORED)("stored %s resolves like readStoredThemePreference + resolveTheme", (_label, raw) => {
    if (raw !== null) localStorage.setItem(THEME_STORAGE_KEY, raw);
    setDevice(prefersLight);
    const expected = resolveTheme(readStoredThemePreference());
    runBoot();
    const html = document.documentElement;
    expect(html.classList.contains(`theme-${expected}`)).toBe(true);
    expect(html.classList.contains(`theme-${expected === "dark" ? "light" : "dark"}`)).toBe(false);
    expect(html.style.colorScheme).toBe(expected);
    expect(meta.content).toBe(
      (expected === "dark" ? darkThemeConfig : lightThemeConfig).token?.colorBgLayout,
    );
  });
});

it("replaces an earlier theme class and keeps other classes", () => {
  document.documentElement.className = "other theme-dark";
  localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify("light"));
  runBoot();
  expect(document.documentElement.classList.contains("other")).toBe(true);
  expect(document.documentElement.classList.contains("theme-dark")).toBe(false);
  expect(document.documentElement.classList.contains("theme-light")).toBe(true);
});

it("never throws, even without storage", () => {
  const spy = jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("denied");
  });
  try {
    expect(runBoot).not.toThrow();
    expect(document.documentElement.classList.contains("theme-dark")).toBe(true);
  } finally {
    spy.mockRestore();
  }
});

it("index.css paints a light first paint with the light config's background and text", () => {
  const rule = /html\.theme-light body\s*\{([^}]*)\}/.exec(INDEX_CSS);
  expect(rule).not.toBeNull();
  const body = rule?.[1] ?? "";
  const bg = /background-color:\s*([^;]+);/.exec(body)?.[1]?.trim().toLowerCase();
  const color = /(?:^|[\s;])color:\s*([^;]+);/.exec(body)?.[1]?.trim().toLowerCase();
  expect(bg).toBe(lightThemeConfig.token?.colorBgLayout?.toLowerCase());
  expect(color).toBe(lightThemeConfig.token?.colorText?.toLowerCase());
});
