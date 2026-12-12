## Context

`ci.yml` triggers on `push` and `pull_request` to `main`, with a concurrency group that cancels only superseded PR runs. Commits land on `main` directly; there is no branch protection. The live checks (`backend/userdata/tests/test_tmdb_live.py`, marker `live_tmdb`) skip unless `RUN_LIVE_TMDB=1` and a key are set, and they use the Django test client, so they need the test database like the rest of the backend suite. Checked 2026-12-11: no test reads a `.md` file or anything under `docs/` or `openspec/` (one assertion message mentions `CLAUDE.md` by name only).

## Goals / Non-Goals

**Goals:**
- Drift found on a schedule; live checks run without anyone remembering.
- Docs pushes free.

**Non-Goals:**
- Notifications beyond GitHub's own failed-run email to the owner.
- Running the live checks on pull requests (a PR from a fork must never see the key).

## Decisions

- **Triggers.** `schedule: - cron: "17 6 * * 1"` (Monday 06:17 UTC, off the top of the hour, when GitHub's scheduler is busiest) and `workflow_dispatch`. The concurrency group already keys on `github.ref`, and `cancel-in-progress` stays false outside PRs.
- **Path filter at workflow level.** `paths-ignore: ["**/*.md", "docs/**", "openspec/**"]` on both `push` and `pull_request`. Simple, and correct while no check is required. If branch protection with required checks is enabled, switch to `dorny/paths-filter`-style job conditions plus one always-run aggregate job; the design records it and CLAUDE.md says it.
  - `**/*.md` also covers `ideas.md`, `CHANGELOG.md`, `CLAUDE.md`. `features.txt` isn't Markdown and still runs CI; acceptable (it changes with a version bump, which changes `package.json` anyway).
- **Live job.** `live-tmdb`, `if: github.event_name == 'schedule' || github.event_name == 'workflow_dispatch'`, same Postgres service, Python and install as `backend`, `env: TMDB_API_KEY: ${{ secrets.TMDB_API_KEY }}` at the job level only, `RUN_LIVE_TMDB: "1"`; first step exits 0 with `::notice::` when the key is empty; then `pytest backend/ -m live_tmdb -v`. `timeout-minutes: 10` (the suite takes about a minute). The existing tests already keep the key out of failure output (`backend_call()`, muted upstream logs).
- **Scheduled runs and inactivity.** GitHub disables a schedule after 60 days without repository activity; the owner re-enables it from the Actions tab. Noted in the README.

## Risks / Trade-offs

- [A required check later] → Documented switch to job-level filters.
- [Docs change that breaks a build] → Nothing built reads those paths; `public/` and `src/` aren't filtered.
- [Weekly TMDB quota] → One run of about a minute's requests a week.
