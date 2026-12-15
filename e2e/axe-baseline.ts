// axe-checks: known accessibility violations, recorded so the scan can fail on
// new ones. Each entry names the page (as in e2e/axe.spec.ts's table), the axe
// rule, the element's selector as axe reports it, and why it isn't fixed here.
// An entry that stops occurring fails the scan too, so this list only shrinks.
// `desktopOnly` entries are on the sidebar, which the phone layout doesn't show.
// A React useId in a target is written ":r:" (the spec's stableTarget).
//
// Filled from the first survey run (2026-12-11); emptied 2026-12-13 when
// backlog item 76 fixed all of them (avatar palette and label, the selected
// menu entry, danger buttons, the collection card's name).

export interface AxeBaselineEntry {
  page: string;
  rule: string;
  target: string;
  reason: string;
  desktopOnly?: boolean;
}

export const AXE_BASELINE: AxeBaselineEntry[] = [];
