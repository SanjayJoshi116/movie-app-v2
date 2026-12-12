## Context

TS e2e specs use `e2e/fixtures.ts` (strict `/api/**` catch-all; unmocked `/api/tmdb/**` gets an empty results page) and run in 3 CI shards under a 12-minute `globalTimeout`. Checked 2026-12-11: no spec routes `image.tmdb.org`, so posters load from the real CDN during tests, and `App.css` `@import`s Poppins from `fonts.googleapis.com`, so the font arrives over the network too. Both make screenshots non-deterministic. Playwright names baselines with a platform suffix (`-linux`, `-win32`), and font rasterizing differs between Windows and the Ubuntu runner, so Windows-made baselines would never match CI. The workflow token is read-only (`permissions: contents: read`), so CI can't commit baselines.

## Goals / Non-Goals

**Goals:**
- Pixel-level regressions on a handful of pages fail CI, reproducibly.

**Non-Goals:**
- Every page or every dialog (the axe and responsive specs cover structure); component-level stories (213 stays merged into this).
- Running locally on Windows.

## Decisions

- **Pages and matrix.** Sign-in, `/home`, `/movies`, `/movie/550`, `/watchlist`, `/stats`, `/recommendations`; dark and light (seeded `cinedb_theme`); widths 375×667, 800×900, 1280×900 (`responsive.spec.ts`'s). 7 × 2 × 3 = 42 full-page screenshots, chromium only (the mobile-chrome project is a Pixel 5 emulation of the 375 case).
- **Determinism.**
  - `page.route("https://image.tmdb.org/**")` → `e2e/assets/poster.png` (one neutral image).
  - `page.route("https://fonts.googleapis.com/**")` → a CSS file declaring `@font-face` Poppins from `e2e/assets/poppins-*.woff2` (OFL-licensed, so it may be committed), routed `fonts.gstatic.com/**` the same way; then `await page.evaluate(() => document.fonts.ready)`.
  - `reducedMotion: "reduce"`, `page.clock.setFixedTime("2026-06-15T12:00:00Z")`, `timezoneId: "UTC"`, `locale: "en-US"`.
  - Masks: the hero's rotating backdrop/title, anything showing "N days ago". Wait for `.ant-skeleton` gone, then images complete (CLAUDE.md's SkeletonCard rule).
  - `toHaveScreenshot({ fullPage: true, maxDiffPixelRatio: 0.002, animations: "disabled" })`.
- **Linux only.** The spec calls `test.skip(process.platform !== "linux", "baselines are made on the CI runner")`, so local Windows runs skip it.
- **Own CI job.** `visual`: one runner, `npx playwright test e2e/visual.spec.ts --project=chromium`, excluded from the sharded `e2e-ts` job (`--grep-invert @visual`, the spec tagged `@visual`), so the shards' time budget doesn't grow. `timeout-minutes: 15`. Uploads `test-results/` on failure.
- **Baseline refresh.** `workflow_dispatch` input `update-visual-baselines: boolean`; when true the `visual` job runs with `--update-snapshots` and uploads `e2e/visual.spec.ts-snapshots/` as an artifact (7 days). The owner downloads and commits it. No write token.
- **First baselines** come from that manual run after the spec lands; until they're committed the job fails with "missing baseline", so the spec lands with its baselines in the same change (task order).

## Built (2026-12-12)

- Fonts are Poppins `.ttf` from google/fonts (`ofl/poppins`, the four imported weights, `OFL.txt` alongside) rather than `woff2`: no converter in the toolchain, and the browser loads either. `poppins.css` points at `fonts.gstatic.com/visual/…`, which the spec's route answers from `e2e/assets/fonts/`.
- The hero is the only mask: with the fixed clock and UTC, relative dates ("3 years ago") are the same every run.
- TMDB list endpoints (trending, discover, the movie and TV category lists) answer one fixed 12-title page, so grids and the hero have content; every other TMDB call keeps the fixtures' empty page.

## Risks / Trade-offs

- [Runner image updates change rendering] → The runner is pinned (`ubuntu-24.04`); a deliberate bump refreshes baselines in the same PR.
- [Flakes from late-loading content] → Positive anchors before the shot; no retries (the suite's rule), fix the wait instead.
- [Baseline churn on intended UI work] → One manual run per intended change; that cost is why it waited for the redesign to settle.
- [Repository size] → 42 PNGs, a few MB; refreshed only on intended changes.
