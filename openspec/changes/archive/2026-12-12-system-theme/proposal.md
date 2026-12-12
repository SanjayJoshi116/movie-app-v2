## Why

The app is dark unless the user switches it, whatever the device is set to, and the only switch is the sidebar's, which phones don't show: a phone user can't change the theme at all. Most devices already say which theme their owner prefers (idea 221).

## What Changes

- A third theme choice, **System**, follows the device's light/dark setting, live (switching the OS setting changes the open page).
- System is the default on a device that never chose a theme. A device that saved Dark or Light keeps it.
- The page opens in the resolved theme from the first paint, System included, with no flash of the other theme. The browser's own UI (address bar color, native controls, scrollbars) follows the resolved theme as today.
- The sidebar's theme button becomes a three-way choice (Dark, Light, System) in the same footer cell, so the sidebar gets no taller.
- Phones get the same choice in the bottom nav's More drawer.

## Capabilities

### New Capabilities
_None._

### Modified Capabilities
- `theme-readability`: "The page opens in the chosen theme" covers System and a light first paint; added: the theme can follow the device, and the theme can be chosen on every screen size.

## Impact

- Frontend: `UIContext` (a stored preference plus the resolved theme; every reader of `theme` keeps getting `dark` or `light`), `documentTheme.ts`, `Sidebar.tsx` footer control, `BottomNav.tsx` More drawer, `public/index.html` and a new `public/theme-boot.js` for first paint.
- nginx: `theme-boot.js` joins `index.html` in the `$entry_cache_control` map (`no-cache`), so a changed file isn't held by the browser. The CSP already allows it (`script-src 'self'`).
- Tests: Playwright configs pin `colorScheme: "dark"` (TS and Python) so unseeded tests keep today's dark default; new Jest and e2e coverage for System.
- No backend or API change; the storage key stays `cinedb_theme` and gains the value `"system"`.
