import type { Theme, ThemePreference } from "../types";
import { darkThemeConfig, lightThemeConfig } from "../theme/antdTheme";

/**
 * Same key and JSON encoding as UIContext's `useLocalStorage("cinedb_theme", "system")`.
 * `public/theme-boot.js` reads it too, with the same rules restated in ES5
 * (kept equal by `themeBoot.test.ts`).
 */
export const THEME_STORAGE_KEY = "cinedb_theme";
/** A device that never chose a theme follows the device (system-theme). */
export const DEFAULT_THEME_PREFERENCE: ThemePreference = "system";
const LIGHT_QUERY = "(prefers-color-scheme: light)";

/** A stored value as a preference: anything but dark, light or system is the default. */
export function toThemePreference(value: unknown): ThemePreference {
  return value === "dark" || value === "light" || value === "system" ? value : DEFAULT_THEME_PREFERENCE;
}

/** The saved choice, read before React renders. Missing or unreadable is `system`. */
export function readStoredThemePreference(): ThemePreference {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    return raw === null ? DEFAULT_THEME_PREFERENCE : toThemePreference(JSON.parse(raw));
  } catch {
    return DEFAULT_THEME_PREFERENCE;
  }
}

/** The device's `prefers-color-scheme: light` query, or null where there's no `matchMedia` (jsdom). */
export function lightSchemeQuery(): MediaQueryList | null {
  return typeof window.matchMedia === "function" ? window.matchMedia(LIGHT_QUERY) : null;
}

/** Whether the device asks for light; dark when it can't say. */
export function systemPrefersLight(): boolean {
  return lightSchemeQuery()?.matches === true;
}

/** The theme a preference shows: System resolves through the device setting. */
export function resolveTheme(pref: ThemePreference, prefersLight = systemPrefersLight()): Theme {
  if (pref === "system") return prefersLight ? "light" : "dark";
  return pref;
}

/** The resolved saved theme, read before React renders. */
export function readStoredTheme(): Theme {
  return resolveTheme(readStoredThemePreference());
}

/**
 * Puts the page and the browser's own UI in `theme`: the body class the CSS
 * keys on, the `<html>` class `theme-boot.js` set for the first paint,
 * `color-scheme` (native controls, popups, scrollbars) and the mobile address
 * bar's `theme-color`. Called once before React renders, then on every change.
 */
export function applyDocumentTheme(theme: Theme): void {
  document.body.classList.toggle("dark-theme", theme === "dark");
  const html = document.documentElement;
  html.classList.toggle("theme-light", theme === "light");
  html.classList.toggle("theme-dark", theme === "dark");
  html.style.colorScheme = theme;
  const background = (theme === "dark" ? darkThemeConfig : lightThemeConfig).token?.colorBgLayout;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta && background) meta.content = background;
}
