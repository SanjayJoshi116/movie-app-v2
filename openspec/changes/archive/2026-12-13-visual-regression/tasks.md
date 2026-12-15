## 1. Stable rendering

- [x] 1.1 `e2e/assets/`: a neutral `poster.png`, Poppins `woff2` files (OFL, license file alongside) and a font CSS; route helpers in the spec for `image.tmdb.org`, `fonts.googleapis.com` and `fonts.gstatic.com`.
- [x] 1.2 `e2e/visual.spec.ts` (`@visual`): the seven pages × two themes × three widths with base mocks plus page mocks, fixed clock, UTC, reduced motion, skeleton-gone and images-complete waits, masks for the hero and relative dates, `toHaveScreenshot` thresholds; skipped off Linux with a reason.

## 2. CI

- [x] 2.1 `ci.yml`: exclude `@visual` from the `e2e-ts` shards; a `visual` job (chromium, pinned actions, time cap, failure artifacts).
- [x] 2.2 `workflow_dispatch` input `update-visual-baselines`: run with `--update-snapshots` and upload the snapshot folder.
- [x] 2.3 After the spec lands, start the manual run, download the baselines, commit them; then the `visual` job runs green on the next push (report the run). (2026-12-12: manual run 48971023944 made 42 baselines, copied into `e2e/visual.spec.ts-snapshots/`, uncommitted. Done 2026-12-13: the 0.50.2 push, CI run 48974130196, ran the `visual` job green, 42 passed.)

## 3. Checks and docs

- [x] 3.1 `npm run typecheck`, `npm run lint`. The spec can't run on the Windows dev machine (it skips there); its first real run is CI's. (2026-12-12: typecheck and lint clean.)
- [x] 3.2 CLAUDE.md (Verification: the visual spec runs only in CI, how to refresh baselines, remote images and fonts are routed locally there), README CI section, CHANGELOG.
