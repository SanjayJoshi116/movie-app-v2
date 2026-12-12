## Why

CI runs only on a push or pull request to `main`. Drift that no commit causes (TMDB changing a response, a runner image or registry moving, like the `ubuntu-latest` move that broke every e2e job) surfaces in the next unrelated push, and the live TMDB checks run only when someone remembers before archiving a TMDB change (idea 233). Meanwhile every docs-only push (`ideas.md`, `CHANGELOG.md`, `openspec/`, which this repository commits often) runs all seven jobs, the three e2e shards included, though no test reads a Markdown file (idea 238).

## What Changes

- A weekly scheduled run (Monday morning UTC) of the whole workflow on `main`, plus a manual trigger.
- A `live-tmdb` job that runs the live TMDB checks (`RUN_LIVE_TMDB=1 pytest -m live_tmdb`) with the key from a repository secret, only on the schedule and the manual trigger, never on a push or pull request.
- A workflow-level `paths-ignore` so pushes and pull requests that change only Markdown files, `docs/` or `openspec/` don't start CI.

## Capabilities

### New Capabilities
_None._

### Modified Capabilities
- `ci-pipeline`: added: CI runs weekly without a push; docs-only changes don't run CI.
- `tmdb-live-checks`: added: the live checks run weekly in CI with a key only that job can read.

## Impact

- `.github/workflows/ci.yml` triggers and one new job; a repository secret `TMDB_API_KEY` the owner adds once (the job skips with a notice when it's missing).
- No application change.
- If branch protection with required checks is turned on later, the path filter must move to job level with an always-run summary job (a skipped workflow leaves a required check pending); recorded in the design and CLAUDE.md.
