## 1. Workflow

- [x] 1.1 `ci.yml`: `schedule` (Mondays 06:17 UTC) and `workflow_dispatch` triggers; `paths-ignore` (`**/*.md`, `docs/**`, `openspec/**`) on `push` and `pull_request`.
- [x] 1.2 `live-tmdb` job: runs only on schedule and manual start, backend's Postgres service and install, key from `secrets.TMDB_API_KEY` at job level only, a notice-and-pass step when it's empty, `RUN_LIVE_TMDB=1 pytest backend/ -m live_tmdb -v`, `timeout-minutes: 10`.
- [x] 1.3 `test_compose_config.py` (or the workflow test it already has): the key secret appears only in the `live-tmdb` job, and that job's `if` names only `schedule`/`workflow_dispatch`; the new job has a time cap and pinned actions.

## 2. Checks and docs

- [x] 2.1 Run the changed backend test file. The schedule and the path filter can only be seen on GitHub: after the change lands, start the workflow by hand once and report the result. (`test_compose_config.py` passed 2026-12-12; the manual GitHub run is still due after landing.)
- [x] 2.2 Owner step (tell the user): add the `TMDB_API_KEY` repository secret.
- [x] 2.3 CLAUDE.md (Live TMDB checks: weekly in CI; the path filter and the required-checks caveat), README CI section (schedule, 60-day inactivity pause), ci-pipeline note in `docs/ARCHITECTURE.md`.
