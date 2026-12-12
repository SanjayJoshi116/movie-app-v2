## 1. Script and budget

- [x] 1.1 `scripts/bundleSize.js`: measure gzipped entry (main, plus `runtime-main` when present) and total (`.js` + `.css` under `build/static`, maps skipped); `scripts/check-bundle-size.js <buildDir>`: compare with `bundle-budget.json`, print a table (stdout and `$GITHUB_STEP_SUMMARY` when set), exit 1 when over.
- [x] 1.2 `scripts/__tests__/bundleSize.test.js` with `node --test`: fixture files under and over budget, maps ignored, missing budget file is an error.
- [x] 1.3 `ci.yml` frontend job: run the check after `npm run build`, and run `node --test "scripts/__tests__/*.test.js"`.

## 2. Budget and docs

- [ ] 2.1 Take CI's first measured sizes (from the step's output in report form, or a local Linux-equivalent build), set budgets at 110% in `bundle-budget.json`. (Provisional budgets set from the 2026-12-11 local build; replace with CI's first numbers.)
- [ ] 2.2 Run `node --test "scripts/__tests__/*.test.js"` and the check against a local build.
- [x] 2.3 CLAUDE.md (Verification: the budget file and when to raise it), README CI section, CHANGELOG.
