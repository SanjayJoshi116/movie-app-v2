## Context

No `forced-colors` or `-ms-high-contrast` rule exists in `src/` or `public/`. Under forced colors the browser replaces text, border and background colors with system colors, removes `box-shadow` and background images, and keeps `outline` (recolored). antd 5 draws several states with backgrounds or color only: `Rate` (full vs empty star is the icon's color), `Menu` (selected item background), `Tabs` (the ink bar is a background), `Switch` (track background), `Radio` (the dot is a background), `Segmented` (the selected thumb is a background), `Progress` (the bar is a background; also `PasswordStrengthMeter`). Our own `.glass-card` and dialog panels are told apart from the page by background and shadow. The watchlist and watched icons already change shape (filled vs outlined), and focus rings use `outline` (`App.css` `.card-link:focus-visible` etc.).

## Goals / Non-Goals

**Goals:**
- Every state above readable in a contrast theme, light or dark.
- No visual change for anyone else.

**Non-Goals:**
- Custom high-contrast or OLED palettes (dropped: a third and fourth copy of every theme-scoped rule).
- Restyling icons or charts (Stats' Recharts series are SVG fills; forced colors leave SVG `fill` from attributes alone in Chromium, checked during implementation and recorded if not).

## Decisions

- **One media block, system colors only.** `@media (forced-colors: active) { … }` at the end of `App.css`, using `Highlight`, `HighlightText`, `CanvasText`, `ButtonText`, `GrayText`. No theme tokens, so no light/dark pair is needed (the parity rule covers theme-scoped rules, and this block is scoped to neither).
- **Per control:**
  - `Rate`: `.ant-rate-star-full .anticon, .ant-rate-star-half .ant-rate-star-first .anticon { color: Highlight }`, empty stars `GrayText`. Star color is `color` on the icon, which forced colors would otherwise flatten to `CanvasText` for all ten.
  - `Menu`: `.ant-menu-item-selected { outline: 2px solid Highlight; outline-offset: -2px }`.
  - `Tabs`: `.ant-tabs-ink-bar { forced-color-adjust: none; background: Highlight }`.
  - `Switch`: a `ButtonText` border on the track, `forced-color-adjust: none` with `Highlight` on `.ant-switch-checked` and the handle in `Canvas`/`ButtonText`, so on and off differ in both position and fill.
  - `Radio` / `Segmented`: `.ant-radio-checked .ant-radio-inner::after`, `.ant-segmented-item-selected` get `forced-color-adjust: none` with `Highlight`, or a `Highlight` outline where a fill can't be kept.
  - `Progress` and the strength meter: `forced-color-adjust: none` + `Highlight` on the filled part, `ButtonText` border on the track.
  - Cards and dialog panels: `.glass-card, .ant-modal-content, .ant-drawer-content { border: 1px solid CanvasText }`.
  - `forced-color-adjust: none` is used only on the small state marks above, never on text, so text keeps the user's colors.
- **Testing with emulation.** Playwright's `forcedColors: "active"` (Chromium) flips the media query; whether Chromium also repaints with the system palette is confirmed in the survey (task 1.1), not assumed. The spec checks computed styles of the marks (outline style, the ink bar's and checked switch's background equal to the computed `Highlight` of a probe element, star colors differ between full and empty) on the rating dialog, the sidebar, a tabbed page (Search), the filter drawer and Mark as Watched, plus a card's border. Computed-style checks hold even if a Chromium version only flips the media query without repainting.

## Risks / Trade-offs

- [antd class names change on upgrade] → The spec fails when a selector stops matching (it asserts the mark, not the CSS), which points at the rule to update.
- [`forced-color-adjust: none` keeping a color the user didn't choose] → Only `Highlight`/`Canvas`, the user's own system colors, are set inside those elements.
- [Charts] → Out of scope; if Recharts series become indistinct, recorded as a follow-up rather than patched here.
