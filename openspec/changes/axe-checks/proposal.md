## Why

Accessibility is guarded by hand-written assertions: named buttons, card links, focus outlines, landmarks and ids, plus the contrast spec. Each assertion was added after a review found its bug, one at a time. Nothing checks the general rules (form labels, ARIA attribute validity, list structure, dialog names, duplicate landmarks) across pages, so the next slip is found only when someone reads for it (ideas.md F4, idea 208).

## What Changes

- An e2e spec runs axe (`@axe-core/playwright`, exact-pinned) on every page over the existing mocked data: each route in both themes on the desktop project, and in the dark theme on the phone project. It fails on any violation not recorded in a baseline file.
- Jest checks run axe (`axe-core`, exact-pinned, the same version) on the dialogs: Rating, Mark as Watched, Add to List, and the CSV, backup and TMDB imports. They fail on any violation.
- First run: list every violation. Fix the small ones in this change. Record the rest in the baseline with a reason. A baseline entry that no longer occurs also fails the spec, so the baseline only shrinks.
- No new API calls: the e2e catch-all rules apply.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `ci-pipeline`: CI fails on a new automated accessibility violation on any page or dialog.

## Impact

- `package.json`: `@axe-core/playwright` and `axe-core` as exact devDependencies.
- New `e2e/axe.spec.ts`, `e2e/axe-baseline.ts`, `src/testUtils/axe.ts` and dialog tests.
- Whatever small fixes the first run asks for, across `src/components` and `src/pages`.
- CI time: about 70 page scans spread over the 3 e2e shards.
- No backend change.
