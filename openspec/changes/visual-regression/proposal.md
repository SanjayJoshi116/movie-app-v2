## Why

The e2e suites check behavior and a few measured layouts (overflow, sidebar height, contrast), but nothing notices when a CSS or theme change shifts how a page looks: a card grid that loses its gap, a dark-only rule missing its light sibling, a tablet rail that wraps. Those have been found by eye, late (idea 74, which also covers what a component gallery, 213, was for). The UI redesign has settled (the account-pages rollout closed in 0.29.0), so baselines won't churn with every change.

## What Changes

- A screenshot spec compares key pages against stored baselines: sign-in, Home, the Movies grid, a movie detail page, Watchlist, Stats and For You, in both themes, at the three widths `responsive.spec.ts` uses (375, 800, 1280), over the mocked e2e data.
- Screenshots are made stable: TMDB images are answered with a fixed local placeholder, Google Fonts requests are answered with a bundled copy of Poppins, reduced motion is on, the clock is fixed, and changing regions (the hero rotation, relative dates) are masked.
- Baselines are made only on the CI runner image, since fonts render differently on the Windows dev machine: the spec runs only on Linux, in its own CI job, and a manual workflow run regenerates the baselines and offers them for download for the owner to commit.

## Capabilities

### New Capabilities
_None._

### Modified Capabilities
- `ci-pipeline`: added: CI compares key pages with their stored screenshots.

## Impact

- New `e2e/visual.spec.ts`, its baselines under `e2e/visual.spec.ts-snapshots/`, a placeholder poster and a Poppins copy under `e2e/assets/`.
- `ci.yml`: a `visual` job (one runner, Linux only) and an `update-visual-baselines` input on `workflow_dispatch`.
- `playwright.config.ts`: the default run on Windows skips the spec; `expect.toHaveScreenshot` thresholds set once.
- No application change.
