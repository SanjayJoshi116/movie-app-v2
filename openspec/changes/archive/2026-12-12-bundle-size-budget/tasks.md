## 1. Script and budget

- [x] 1.1 `scripts/bundleSize.js`: measure gzipped entry (main, plus `runtime-main` when present) and total (`.js` + `.css` under `build/static`, maps skipped); `scripts/check-bundle-size.js <buildDir>`: compare with `bundle-budget.json`, print a table (stdout and `$GITHUB_STEP_SUMMARY` when set), exit 1 when over.
- [x] 1.2 `scripts/__tests__/bundleSize.test.js` with `node --test`: fixture files under and over budget, maps ignored, missing budget file is an error.
- [x] 1.3 `ci.yml` frontend job: run the check after `npm run build`, and run `node --test "scripts/__tests__/*.test.js"`.

## 2. Budget and docs

- [x] 2.1 Take CI's first measured sizes (from the step's output in report form, or a local Linux-equivalent build), set budgets at 110% in `bundle-budget.json`. (2026-12-12: run 48950882858 measured entry 503.2 KiB (515,277 B) and total 850.9 KiB (871,322 B); budgets set to 567,000 B and 958,500 B.)
- [x] 2.2 Run `node --test "scripts/__tests__/*.test.js"` and the check against a local build. (2026-12-12: `node --test` passed locally (5); the check ran against CI's real build in run 48950882858 and passed: entry 503.2 KB, total 850.9 KB, both under the provisional budgets.)
- [x] 2.3 CLAUDE.md (Verification: the budget file and when to raise it), README CI section, CHANGELOG.
