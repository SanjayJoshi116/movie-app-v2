## Why

Windows contrast themes (forced colors) replace the page's colors with a few system colors and drop backgrounds and shadows. Several controls in the app show their state only through color or a background: the stars picked in the rating dialog, the selected sidebar entry, the active tab's underline, switches, radio dots, segmented choices and progress bars. In a contrast theme a user can't tell which rating they picked or which tab is open. The app has no `forced-colors` rule today (idea 73, rescoped from custom high-contrast themes: the OS already provides them).

## What Changes

- Under forced colors, every control that marks its state with color alone gets a system-color mark that survives: picked rating stars, the selected navigation entry, the active tab, switch on/off, the chosen radio and segmented option, progress and strength bars.
- Poster cards and panels whose edges were drawn with background or shadow get a visible border.
- Focus outlines stay visible (they already use `outline`, which forced colors keeps; checked, not changed).
- An e2e spec runs with Playwright's forced-colors emulation and checks each of these.
- No change outside forced colors: every rule sits in one `@media (forced-colors: active)` block.

## Capabilities

### New Capabilities
_None._

### Modified Capabilities
- `accessibility`: added: state and edges stay visible in Windows contrast themes.

## Impact

- Frontend CSS only: one `@media (forced-colors: active)` block in `App.css` (system color keywords, no theme tokens, so no light/dark pair is needed).
- Tests: `e2e/forced-colors.spec.ts` (desktop project; mocked data, the strict catch-all).
- No backend, API or nginx change.
