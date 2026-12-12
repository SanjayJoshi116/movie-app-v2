## 1. Setup

- [x] 1.1 Add `@axe-core/playwright` 4.14.1 and `axe-core` 4.14.1 as exact devDependencies.
- [x] 1.2 `src/testUtils/axe.ts`: `expectNoAxeViolations(container)` over `axe-core` (color-contrast and region off), with a readable failure listing rule, help and target.

## 2. Survey

- [x] 2.1 `e2e/axe.spec.ts` in report-only mode: route table from `App.tsx`, per-page anchor wait, skeletons gone, both themes on desktop, dark on phone; collect violations into the test output.
- [x] 2.2 Run the survey (CI run or one local run of this spec only) and write the list into this change's notes.
- [x] 2.3 Fix the small violations (missing names, invalid ARIA, duplicate ids). Record the rest in `e2e/axe-baseline.ts` with reasons, and add one BUG_BACKLOG item for those not caused by antd internals.

## 3. Enforce

- [x] 3.1 Switch the spec to failing on unlisted violations and on listed ones that no longer occur.
- [x] 3.2 Jest axe tests for `RatingModal`, `MarkWatchedModal`, `AddToListModal`, `CSVUploadModal`, the backup import dialog and `TmdbImportModal` (open state, mocked APIs as in their existing tests).
- [x] 3.3 Confirm no unmocked API call fails a test at teardown. Add mocks to the spec's setup, never loosen the catch-all.

## 4. Checks and docs

- [x] 4.1 `npm run typecheck`, `npm run lint`, and the new Jest tests.
- [x] 4.2 Check shard times in the CI run stay well under the 12-minute `globalTimeout`. (2026-12-12, run 48950882858 on 0.50.0: shard 1 ran 9.1 min of tests, shard 2 5.8, shard 3 7.6, all under 12 min; shard 1 is close, so a fourth shard is next if it grows.)
- [x] 4.3 CLAUDE.md: a line under Verification on the axe spec and baseline (a new page joins the route table; a new dialog gets a Jest axe test), and the exact-pin pair.
