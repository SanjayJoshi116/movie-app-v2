## Why

The backend always runs three gunicorn workers, and each one loads Django, numpy and scikit-learn on its own: a worker measured about 173 MB resident after loading the app (dev machine, 2026-12-10). On a small host serving one or two people, the three-worker floor (over 500 MB before any request) is most of the memory, with no way to lower it short of editing the image (ideas.md 168).

## What Changes

- `docker-entrypoint.sh` reads the worker count from `WEB_WORKERS` (default 3, the current value); `docker-compose.yml` passes it through from the shell or root `.env`, as it does `TRUSTED_PROXY_COUNT`.
- A value that isn't a whole number from 1 to 8 stops the container at startup with a message naming `WEB_WORKERS`, rather than starting gunicorn with a bad value.
- Threads per worker (8) and `--timeout` stay fixed and explicit: the TMDB pool sizes and the endpoint time budgets are pinned to those two per process, so the worker count changes none of them.

## Capabilities

### New Capabilities
<!-- none -->

### Modified Capabilities
- `container-deployment`: adds a requirement that the backend's worker count is configurable per deploy, validated at startup.

## Impact

- `backend/docker-entrypoint.sh`, `docker-compose.yml`.
- Tests: `test_startup_warmup.py` (the gunicorn line still has fixed threads and timeout, and reads its workers from `WEB_WORKERS`), `test_compose_config.py` (compose passes it with default 3).
- README (Docker setup, environment), CLAUDE.md (the gunicorn description). No settings, API or frontend change; Docker isn't on the dev machine, so the real start is checked by CI's `docker` job.
