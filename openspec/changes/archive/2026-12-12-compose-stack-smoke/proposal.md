## Why

CI builds both images and checks each alone (`check --deploy` in the backend image, `smoke-frontend.sh` against nginx with no backend behind it), but the real path, nginx → gunicorn → PostgreSQL started by `docker-compose.yml`, never runs together. Entrypoint order, a migration that fails from an empty database, proxy headers reaching Django, and the threaded gunicorn setup are only ever exercised by a first real deploy. Migrations are also only ever applied to an empty test database, so one that works from scratch but not over existing rows (0031's in-place encryption is the kind) would ship (ideas 232 and 235).

## What Changes

- The `docker` job starts the whole compose stack from the images it just built, with generated placeholder secrets, waits for every healthcheck, and then, through nginx only: registers an account, signs in, adds a watchlist title and reads it back, and checks the `/api/` responses' security headers (no gzip there) and the `/static/` cache headers.
- An upgrade check: the job also builds the backend image from the commit the change starts from (the pull request's base, or the previous commit on `main`), starts the stack with it on a fresh volume, seeds a demo library through `seed_demo`, then replaces the backend with the new image on the same volume and reruns the checks plus a read of the seeded library. A migration that breaks existing data fails CI.
- The job's time cap rises to fit both runs.

## Capabilities

### New Capabilities
_None._

### Modified Capabilities
- `ci-pipeline`: "CI builds the production images" also runs the images together as the compose stack; added: CI checks that the new backend upgrades a database made by the previous one.

## Impact

- `.github/workflows/ci.yml` `docker` job (new steps, `timeout-minutes` 20 → 35), a compose override for CI (`.github/ci/compose.ci.yml`: built image tags, a console mail backend, `ALLOWED_HOSTS=localhost`), a new `.github/scripts/smoke-stack.sh`.
- `test_compose_config.py` checks the override keeps compose's services and pins.
- No application change. CI only; no secrets needed (every value is generated per run).
