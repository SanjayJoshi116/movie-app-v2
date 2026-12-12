## 1. Preference and resolved theme

- [x] 1.1 `ThemePreference` type; `documentTheme.ts`: `readStoredThemePreference()` (missing/unreadable → `system`), `resolveTheme(pref)` (`matchMedia`, none → dark), `applyDocumentTheme` keeps the `<html>` class in step.
- [x] 1.2 `UIContext`: store the preference (`useLocalStorage("cinedb_theme", "system")`), expose `themePreference`, `setThemePreference` and the resolved `theme`; follow `prefers-color-scheme` changes only while System; remove `toggleTheme` and update its callers and the `UIContextType` pick.
- [x] 1.3 `index.tsx` applies the resolved theme before render, as today.

## 2. First paint

- [x] 2.1 `public/theme-boot.js` (plain ES5): read `cinedb_theme`, resolve, set `html.theme-light`/`theme-dark`, `color-scheme` and the `theme-color` meta; never throw. Load it in `public/index.html`'s `<head>` before any stylesheet-dependent paint.
- [x] 2.2 `index.css`: `html.theme-light body` with the light config's `colorBgLayout` and `colorText`, so the hardcoded `dark-theme` body class can't paint dark first; a Jest test reads `index.css` and checks the two values still match `lightThemeConfig`.
- [x] 2.3 `nginx.conf`: `/theme-boot.js` in the `$entry_cache_control` map (`no-cache`); `test_nginx_conf.py` and the smoke script check the header.
- [x] 2.4 Jest: run `public/theme-boot.js` in jsdom for each stored value (none, `dark`, `light`, `system`, garbage) and both device settings, and compare with `readStoredThemePreference` + `resolveTheme`.

## 3. Controls

- [x] 3.1 Sidebar footer: the theme button opens a `Dropdown` (Dark, Light, System, current one checked), icon by preference, named "Theme: <choice>", `getPopupContainer` inside the sidebar; same cell in the 64 px rail. Check `scrollHeight` vs `clientHeight` at 1366×768 on a browse page. *(2026-12-12: 768/768 on /movies, /tv, /anime and /home, both themes; the menu opens at 553–657 px, inside the viewport.)*
- [x] 3.2 `BottomNav` More drawer: a labelled "Theme" `Segmented` (Dark / Light / System).
- [x] 3.3 Jest: the sidebar menu and the drawer control set the preference; System follows a mocked `matchMedia` change; a saved Light is kept.

## 4. Checks and docs

- [x] 4.1 `playwright.config.ts` `use.colorScheme: "dark"`; `e2e/python/conftest.py` `browser_context_args` `color_scheme: "dark"`.
- [x] 4.2 e2e `e2e/system-theme.spec.ts`: no stored theme + `colorScheme: "light"` → light page and `theme-color`; `emulateMedia` to dark → page turns dark without reload; saved Dark on a light device stays dark; the phone drawer control. Add System to `theme-readability.spec.ts` if it doesn't cost a new run per page.
- [x] 4.3 `npm run typecheck`, `npm run lint`, the Jest tests of the changed files, `test_nginx_conf.py`.
- [x] 4.4 CLAUDE.md (Theme on the document: preference vs resolved theme, `theme-boot.js`, the Playwright `colorScheme` pin; `useLocalStorage` JSON note now lists `"system"`), README, features.txt.
