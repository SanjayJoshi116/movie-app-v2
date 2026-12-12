## 1. Survey

- [x] 1.1 One local look (throwaway Playwright script, `forcedColors: "active"`, both themes) at the rating dialog, sidebar, Search tabs, filter drawer, Mark as Watched, Episode Guide's spoiler switch, Anime's segmented toggle, the password strength meter and a poster grid; note which states vanish and whether Stats' charts stay distinct. Delete the script. *(Done 2026-12-12, seeded demo account, both themes. Found: the active category button (Movies/TV/Anime "Discover", "Popular"…) lost its gold fill and looked like the others; the dialog and drawer border never applied (antd's `.ant-modal .ant-modal-content` is more specific). Stats: the donut, ratings bars and heatmap vanish, the line chart's dots stay; left out of scope, backlog item 78.)*

## 2. Rules

- [x] 2.1 `App.css`: one `@media (forced-colors: active)` block at the end with the per-control rules from design.md (system colors only, `forced-color-adjust: none` only on state marks), plus any state the survey found that the list missed. *(Added from the survey: category buttons carry `aria-pressed` and a pressed one is outlined; the card/dialog/drawer border is `!important`.)*
- [x] 2.2 Check the block changes nothing outside forced colors (same screenshots of the survey pages without emulation). *(Same pages unchanged without emulation; the new `aria-pressed` outline computes `none` there.)*

## 3. Checks and docs

- [x] 3.1 e2e `e2e/forced-colors.spec.ts` (desktop project, `page.emulateMedia({ forcedColors: "active" })` in `beforeEach`): picked vs empty stars differ; selected menu entry has a visible outline; the Search tabs' ink bar is `Highlight`; a checked switch differs from an unchecked one; the chosen segmented option is marked; a poster card has a border. Mocked data, no unmocked app API call.
- [x] 3.2 `npm run typecheck`, `npm run lint`.
- [x] 3.3 CLAUDE.md (a new control that shows state by color alone needs a rule in the forced-colors block; that block uses system colors and needs no light/dark pair), README, features.txt; a backlog note for anything left (charts).
