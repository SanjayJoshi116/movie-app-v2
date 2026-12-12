## Context

`UIContext` holds `theme` (`"dark" | "light"`) through `useLocalStorage("cinedb_theme", "dark")`, which reads the key but never writes the default, so a device that never toggled has no key. `readStoredTheme()` and `applyDocumentTheme()` (`src/utils/documentTheme.ts`) set the body class, `color-scheme` and the `theme-color` meta; `index.tsx` calls them before React renders, and `public/index.html` ships `<body class="dark-theme">` for the paint before the bundle, since the CSP forbids an inline script. Dozens of components read `theme === "dark"`. The only control is the sidebar footer's sun/moon button; `BottomNav` has none, so phones can't change the theme. Playwright contexts default to `colorScheme: "light"`.

## Goals / Non-Goals

**Goals:**
- System as a third, default choice, live, with a correct first paint for every combination.
- A theme control on phones.

**Non-Goals:**
- More themes (high contrast is `forced-colors-support`; OLED was dropped).
- Syncing the choice across devices.

## Decisions

- **Preference and resolved theme are separate.** Stored value `ThemePreference = "dark" | "light" | "system"` under the same key; a missing or unreadable value is `"system"`. `UIContext` exposes `themePreference`, `setThemePreference`, and `theme`, the resolved `"dark" | "light"` every existing reader keeps using. Resolution: `system` → `matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark"`, with a `change` listener only while the preference is `system`; no `matchMedia` (jsdom) → dark. `toggleTheme` is removed and its one caller replaced.
- **First paint through a small same-origin script.** CSS alone can't read localStorage: a `prefers-color-scheme` rule would paint light for a device that saved Dark on a light OS. `public/theme-boot.js`, loaded with a plain blocking `<script src="%PUBLIC_URL%/theme-boot.js">` in `<head>` (allowed by `script-src 'self'`), reads `cinedb_theme` with the same rules, resolves it, and sets a class on `<html>` (`theme-light` or `theme-dark`), `color-scheme`, and the `theme-color` meta. `index.css` gets a minimal `html.theme-light body` rule (light layout background and text color from the light config) so the body's hardcoded `dark-theme` class can't paint dark first; `applyDocumentTheme` then sets the body class as today and keeps the `<html>` class in step. The two readers (boot script and `readStoredTheme`) share their rules by test, not code: the boot script is plain ES5 outside the bundle.
  - Alternative: CSS `@media (prefers-color-scheme: light)` only. Rejected for the saved-Dark-on-light-OS flash.
  - Alternative: inline script with a CSP hash. Rejected: the CSP is static in `nginx.conf` and CRA rewrites `index.html`, so the hash would drift.
  - The script is blocking but tiny and same-origin; nginx serves it `no-cache` (joins `$entry_cache_control`), so a 304 most of the time.
- **Sidebar control.** The footer button stays one cell: an icon for the current preference (moon, sun, desktop) opening an antd `Dropdown` menu with Dark, Light, System as checkable items (`menu.selectable`, `selectedKeys`). `getPopupContainer` mounts it inside the sticky sidebar, as `SearchBox` does; in the 64 px rail it keeps the same grid cell. Button named "Theme: System" etc.
- **Phone control.** The More drawer gets a "Theme" row with an antd `Segmented` (Dark / Light / System), labelled, applied on change. The drawer has room; the bottom bar itself is unchanged.
- **Tests keep dark.** `playwright.config.ts` `use.colorScheme: "dark"` and the Python conftest's `browser_context_args` `color_scheme: "dark"`, so tests that seed no theme see today's dark default through System. Specs that seed `cinedb_theme` are unaffected. A new e2e spec covers System with `colorScheme: "light"`.

## Risks / Trade-offs

- [A blocking script in `<head>`] → Same origin, under 1 KB, cached with revalidation; the alternative is a wrong-theme flash on every load for some users.
- [Two copies of the resolve rule] → A Jest test loads `public/theme-boot.js` into jsdom and checks it against `readStoredTheme` for every stored value and both device settings.
- [Users who were dark by default become System] → Only devices that never chose a theme; on a light OS they now open light. That is the point of the change, and the control is now on every screen size.
- [`theme-readability.spec.ts` and the axe spec seed themes explicitly] → Unaffected; the config pin covers the rest.
