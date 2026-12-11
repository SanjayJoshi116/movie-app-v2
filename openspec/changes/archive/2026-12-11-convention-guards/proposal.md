## Why

Several CLAUDE.md rules with no legitimate exception are enforced only by reading, and the CSV/backup parsers took four rounds of review fixes (an emoji split by a cut, `550x` read as 550, 30 February rolling over, formula prefixes), each found one at a time. Lint and Jest already gate CI; teaching them these rules finds the next slip mechanically (ideas.md F2, ideas 186 and 187).

## What Changes

- ESLint `no-restricted-syntax` rules, errors under the existing `--max-warnings=0`:
  - `toISOString().slice(0, 10)` / `.substring(0, 10)` in `src/` (use `localISODate`);
  - `navigate(-1)` in `src/` outside `src/utils/goBack.ts` (use `goBack`);
  - `api.get(` in `src/api/tmdb.ts` outside `sharedGet` (the one legitimate call carries a commented disable);
  - a hex color string literal in `src/` outside `constants/`, `theme/`, `utils/colors.ts`, `pages/StatsPage.tsx` and test files.
  All four are clean today, so the rules land without a fix-up. Numeric `fontSize` and `sessionStorage.setItem` stay review-only (they have allowed uses lint can't tell apart).
- The ESLint config moves from `package.json`'s `eslintConfig` to `.eslintrc.js`, so the selector lists are defined once and reused by the per-folder overrides (an override replaces a rule's options rather than merging them).
- Property-based Jest tests with `fast-check` (one exact-pinned dev dependency, fixed seed) for the import parsers: CSV round trip through `buildCSVString` → `parseCSV`, `cutChars`, `normalizeWatchedAt`, `parseId`. Any counterexample they find is fixed in this change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `ci-pipeline`: lint rejects the four convention breaks; the parser properties run with the unit tests under a fixed seed.

## Impact

- New `.eslintrc.js`; `package.json` loses `eslintConfig`, gains `fast-check` (exact); `package-lock.json`.
- New `src/utils/__tests__/csvProperties.test.ts`; possibly fixes in `src/utils/csvParse.ts` / `src/utils/export.ts` if a property fails.
- CLAUDE.md "Verification" (config file location, the e2e override sentence) and the conventions those rules now enforce.
