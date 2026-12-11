## Context

The e2e suite (Playwright 1.60, `chromium` and `mobile-chrome` projects, 3 CI shards under a 12-minute `globalTimeout`) mocks every app API call through `e2e/fixtures.ts`. The strict catch-all fails a test on an unmocked `/api/**` call, and unmocked `/api/tmdb/**` calls get an empty page. Jest runs under CRA's Jest 27 with jsdom 16. CLAUDE.md requires exact pins for test tools (`fast-check` 3.23.2 is the precedent) and forbids loosening the catch-all.

## Goals / Non-Goals

**Goals:**
- A mechanical floor under the hand-written accessibility assertions, on every route and the main dialogs.
- A baseline that can only shrink.

**Non-Goals:**
- Color contrast in Jest: jsdom can't compute it, and `themeContrast.test.ts` plus `e2e/theme-readability.spec.ts` already cover it. The e2e scan keeps axe's `color-contrast` rule on.
- Fixing every existing violation in this change. Large ones are recorded with a reason and become backlog items.
- The Python e2e suite.

## Decisions

1. **`@axe-core/playwright` 4.14.1 for e2e, plain `axe-core` 4.14.1 for Jest, not `jest-axe`.** `jest-axe` 11 pulls in `jest-matcher-utils` 30 and its own `axe-core` 4.12. That is a second axe version beside Playwright's and a Jest 30 helper inside Jest 27. A 20-line `src/testUtils/axe.ts` (`axe.run(container, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } })`, failing with each violation's rule, help text and target) gives the same check with one version. Both packages are exact pins, bumped together.
2. **One data-driven spec.** `e2e/axe.spec.ts` holds a table of `{ path, name, setup? }` covering every route in `App.tsx`, including signed-out pages and the detail pages (`movieDetail()`/`tvDetail()` from the fixtures). For each it waits for a page-specific anchor (heading or empty state, never a sleep), with `.ant-skeleton` gone, then runs `new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])`. Desktop runs both themes (theme set through `localStorage` as JSON, per the `useLocalStorage` rule). The phone project runs dark only, which keeps the scan count near 70.
3. **The baseline is keyed by page, rule and target, and is checked both ways.** `e2e/axe-baseline.ts` exports `{ page, rule, target, reason }[]`. The spec fails on a violation not listed, and on a listed one that didn't occur on that page, so fixed entries get removed. Third-party markup that can't be fixed here (antd internals) is recorded with the antd component named in the reason.
4. **Order: list first, then fix, then enforce.** Task 2 runs the spec in report-only mode and writes the full list into the change's notes. Small fixes (missing names, wrong ARIA) are made in the same change. The rest go to the baseline and to one BUG_BACKLOG item. Only then is the spec switched to failing.

## Risks / Trade-offs

- [CI time] → About 70 scans at roughly 1 to 2 seconds each, spread over 3 shards. Measured in the first CI run; if a shard nears 12 minutes, add a shard (the CLAUDE.md rule), never raise the worker count.
- [antd markup violations that can't be fixed here] → Baseline entries name the component. Two-way checking reveals them when an antd upgrade fixes them.
- [Flaky results while content is still loading] → Each page waits for its own anchor and for skeletons to be gone. A failure lists the rule and target so it can be fixed in the wait, not by retrying.

## Survey notes (2026-12-11)

One local run of `e2e/axe.spec.ts` in report-only mode (both projects), plus a throwaway detail scan for contrast ratios. Every violation is `serious`, none comes from antd internals, and none was a missing name, invalid ARIA or a duplicate id, so nothing was small enough to fix here. All are recorded in `e2e/axe-baseline.ts` and as BUG_BACKLOG item 76:

- `color-contrast` on `.ant-avatar-string`, every signed-in page (desktop): fallback avatar initials, white on `#16a085`, 3.28:1 at 18px bold.
- `label-content-name-mismatch` on `.sidebar-avatar-btn`, every signed-in page (desktop): named "Edit profile", shows the initials. Tried `aria-hidden` on the avatar: still flagged, since the rule reads visible text; reverted.
- `color-contrast` on the selected sidebar menu link (desktop, every page with a highlighted entry): 4.0:1 dark, 1.59:1 light.
- `color-contrast` on antd danger buttons: "Secure my account" (`/undo-change`, 4.23:1 dark, 3.26:1 light) and "Delete List" (`/lists/3`, 3.93:1 dark, 3.21:1 light).
- `label-content-name-mismatch` on `.card-link` (`/collection/50`): a poster-less card's name is the title, its visible text adds "No Image" and the year. Tried adding the year to the name: still flagged by "No Image"; reverted.

Setup problems the survey surfaced, fixed in the spec: For You also calls `recommendations/followed-people/` (now mocked in its setup). Seven page loads timed out under several local workers; the enforced run uses one worker, as CI does. The baseline gained `desktopOnly`, because sidebar entries don't occur in the phone project and the two-way check would otherwise fail there.
