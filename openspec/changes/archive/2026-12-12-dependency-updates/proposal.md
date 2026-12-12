## Why

Every action, base image and package is pinned to an exact SHA, digest or version, so nothing moves on its own, and nothing moves at all unless someone schedules a bump, which nobody does. Security fixes and runner-compatibility updates wait for an unrelated failure (idea 230).

## What Changes

- Dependabot version updates, configured by one file in the repository: GitHub Actions (SHA pins with their version comments), the Dockerfiles' and compose's base images (digests), npm, and the backend's and the Python e2e suite's pip pins, checked weekly and grouped per ecosystem (minor and patch together, majors as their own pull requests).
- Updates the app can't take are held back by rule: Node stays on 22, and the packages Create React App's Jest 27 limits (`fast-check` 3.x and the like) don't get major bumps.
- Pairs that must move together (`@playwright/test` with the pip `playwright` pin, ruff in both files, CI's Node and Python versions with the Docker bases, CI's Postgres service with compose's) aren't something Dependabot can coordinate. The existing pin tests fail such a pull request and name the other half; the README says how to finish one, including regenerating `backend/constraints.txt`.

## Capabilities

### New Capabilities
_None._

### Modified Capabilities
- `ci-pipeline`: added: pinned versions are offered for update weekly.

## Impact

- New `.github/dependabot.yml`. No workflow or application change; Dependabot's pull requests run the normal CI.
- `test_compose_config.py` checks the file covers every ecosystem and directory that holds a pin.
- The owner reviews and merges the pull requests; nothing merges automatically.
