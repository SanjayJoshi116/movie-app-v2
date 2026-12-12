## 1. Configuration

- [x] 1.1 Check with Dependabot's documentation whether its pip updater edits `backend/constraints.txt` and `e2e/python/constraints.txt`, and whether the `docker-compose` ecosystem updates a digest-pinned image; record the answer in design.md.
- [x] 1.2 `.github/dependabot.yml`: the six ecosystem/directory entries, weekly Monday, minor+patch groups, majors separate, PR limit 5, `ignore` rules with reasons (Node majors, `fast-check`, React 18 family, TypeScript majors).
- [x] 1.3 `test_compose_config.py`: every pin location has an entry; the Node-major ignore exists.

## 2. Checks and docs

- [x] 2.1 Run `test_compose_config.py`. Dependabot itself runs only on GitHub: after the change lands, check its first run on the Insights → Dependency graph → Dependabot tab and report what it opened. (2026-12-12: `test_compose_config.py` passes. The first run, right after the push, opened 21 PRs at once, each with a full CI run that queued main's behind them; their runs were cancelled, all 21 closed, and every entry set to `open-pull-requests-limit: 0`, so Dependabot is paused until resumed one ecosystem at a time.)
- [x] 2.2 README: "Finishing a dependency PR" (regenerate constraints, move the paired pin named by the failing test, CI's own Node/Python/Postgres values).
- [x] 2.3 CLAUDE.md (Everything CI runs is pinned: Dependabot proposes bumps; paired pins still move by hand), CHANGELOG.
