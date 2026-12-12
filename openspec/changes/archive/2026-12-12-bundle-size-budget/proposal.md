## Why

The frontend job builds the production bundle and checks nothing about it. A lazy page that pulls a big library into the main chunk, or a new dependency imported app-wide, makes every first visit slower and shows up nowhere until someone measures (idea 75). Measured 2026-12-11 on a local build: main chunk about 510 KB gzipped (1.67 MB raw), all JavaScript about 858 KB gzipped over 42 files.

## What Changes

- After `npm run build`, a small script measures the gzipped size of the main chunk and of all JavaScript and CSS under `build/static`, prints both against their budgets in the job summary, and fails the frontend job when either is over.
- Budgets live in one checked-in file, set about 10% above the sizes measured when the change lands. Raising one is a deliberate edit in the pull request that needs it, with a line saying why.

## Capabilities

### New Capabilities
_None._

### Modified Capabilities
- `ci-pipeline`: added: CI fails when the shipped bundle outgrows its budget.

## Impact

- New `scripts/check-bundle-size.js` (Node, no dependencies) and `bundle-budget.json`; one step in `ci.yml`'s frontend job.
- No application or Docker change (`scripts/` stays out of the image build context).
