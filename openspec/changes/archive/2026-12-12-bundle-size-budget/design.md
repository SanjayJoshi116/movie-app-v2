## Context

CRA writes `build/static/js/main.<hash>.js` (the entry chunk; the runtime chunk is a separate file because `INLINE_RUNTIME_CHUNK=false`), lazy page chunks `<n>.<hash>.chunk.js`, and `build/static/css/`. `ci.yml`'s frontend job runs `npm run build` with `INLINE_RUNTIME_CHUNK=false` and stops. nginx serves these gzipped, so gzipped size is what a visitor downloads. Measured 2026-12-11 (local build): main 509,912 B gzipped, all JS 858,413 B gzipped, CSS about 17 KB raw.

## Goals / Non-Goals

**Goals:**
- A size regression fails the pull request that causes it, with numbers.

**Non-Goals:**
- Per-route budgets or a bundle analyzer report (rerun `source-map-explorer` locally when the check fails).
- Brotli (nginx serves gzip).

## Decisions

- **Two budgets.** `entryGzipBytes` (main chunk plus `runtime-main` when the build emits it, as CI's does with `INLINE_RUNTIME_CHUNK=false`: what every first visit downloads before any page) and `totalGzipBytes` (every `.js` and `.css` under `build/static`). Per-chunk budgets would need updating for every new page.
- **Gzip in the script.** Node's `zlib.gzipSync` at level 9 (nginx's level differs slightly; the budget is relative, so consistency matters, not the exact byte count). `.map` and `.LICENSE.txt` files are skipped.
- **Budget file.** `bundle-budget.json` at the root: `{ "entryGzipBytes": …, "totalGzipBytes": …, "note": "why the last raise" }`, set to 110% of the sizes measured in CI's build when the change lands (CI's numbers, not the Windows build's; line endings and paths can differ).
- **Output.** A table in `$GITHUB_STEP_SUMMARY` (size, budget, headroom) and the same lines on stdout; exit 1 when over. Run by `node scripts/check-bundle-size.js build` after the build step.
- **Test.** A unit test of the script's pure measuring function with a temporary directory of fixture files (`src/` imports can't reach `scripts/`, so the logic lives in `scripts/bundleSize.js` and the test sits under `scripts/__tests__/`, run by Node's built-in `node --test` to stay outside CRA's Jest roots).

## Risks / Trade-offs

- [Dependency bumps grow the bundle slightly] → 10% headroom; a raise with a note when it runs out.
- [Gzip level differs from nginx] → Same script every run, so comparisons are fair.
