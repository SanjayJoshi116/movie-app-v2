## Context

Pins live in: `.github/workflows/ci.yml` (actions by SHA + comment, `runs-on: ubuntu-24.04`, `node-version`/`python-version`, the Postgres service image), `Dockerfile.frontend` and `backend/Dockerfile` (`name:<version>@sha256:<digest>`), `docker-compose.yml` (Postgres), `package.json` (exact for tools like `@playwright/test`, `fast-check`, `wait-on`, `axe-core`; ranges for the app) with `package-lock.json`, `backend/requirements.txt` (direct) and `requirements-test.txt`, the generated `backend/constraints.txt` ("Don't edit by hand"), `e2e/python/requirements.txt` + generated `constraints.txt`. Pair checks: `test_compose_config.py` (CI versions = image tags, CI Postgres = compose Postgres, digests present), `test_dependency_versions.py` (Django major.minor, ruff installed = pinned, `@playwright/test` = pip `playwright`). The repository is on GitHub; commits land on `main` directly, so Dependabot's pull requests are the only PRs.

## Goals / Non-Goals

**Goals:**
- Updates proposed on a schedule, in few pull requests, without breaking the pin rules.

**Non-Goals:**
- Auto-merge (the owner merges).
- A bot that edits paired pins or regenerates constraints (Renovate, or a write-token workflow): only if the hand follow-ups become most of the work.

## Decisions

- **Dependabot, not Renovate.** One file, no app install. Ecosystems and directories: `github-actions` `/`; `docker` `/` (Dockerfile.frontend) and `/backend`; `docker-compose` `/`; `npm` `/`; `pip` `/backend` and `/e2e/python`. Weekly, Monday, before the scheduled CI run (`ci-schedule-and-skips`) so a week's PRs exist when it runs.
- **Groups.** Per ecosystem, `update-types: [minor, patch]` in one group; majors ungrouped. `open-pull-requests-limit: 5` per entry.
- **Held back.** `docker`: `ignore` `node` `version-update:semver-major` (stays on 22); `npm`: `ignore` majors of `fast-check` (Jest 27 can't load 4.x), `react`/`react-dom`/`@types/react*` (CRA 5 and antd 5 on 18), `typescript` majors (CRA's ESLint parser range). Each ignore carries a comment with its reason, as the pins do.
- **Constraints files.** Whether Dependabot's pip updater edits `constraints.txt` (not referenced by `-r`) is checked in the first task. If it doesn't, a bump of a direct pin conflicts with the constraints pin and `pip install -c` fails in CI, which is the signal to regenerate it by the documented command in that PR. The README gets a "Finishing a dependency PR" section: regenerate constraints, move the pair named by the failing test, push to the Dependabot branch.
- **CI's own pins Dependabot can't see.** `node-version`, `python-version`, `runs-on` and the CI Postgres service image aren't updated by it; the pin tests fail the Docker-base PR until the CI value matches, which is the reminder.
- **Coverage test.** `test_compose_config.py` reads `.github/dependabot.yml` with a regex over its `package-ecosystem`/`directory` pairs, as it already reads the compose file (PyYAML isn't installed in the backend env), and asserts every pin location above is listed.

## Risks / Trade-offs

- [Red PRs for paired pins] → Expected and self-explaining via the test messages; still less work than finding the bumps by hand.
- [Weekly PR volume] → Grouping keeps it to about one PR per ecosystem plus the occasional major.
- [A malicious upstream release] → PRs never merge themselves; `vulnerability-scans` and the full CI run on each.
