## Context

See proposal.md for why. `docker-entrypoint.sh` ends with `exec gunicorn … --workers 3 --worker-class gthread --threads 8 --timeout 30`. Tests read that line: the budget pins (`test_notifications`, `test_followed_people`, `test_ratings`, `test_tmdb_proxy`, …) take `--timeout` from it, and `test_startup_warmup` takes `--threads` to check every TMDB pool covers the threads. All of those are per process, so the worker count is free. State shared across workers already lives in the database (throttle counters in `DatabaseCache`, `LoginFailure`, the refresh `refreshing_since` stamp), and each worker keeps up to one DB connection per thread for `CONN_MAX_AGE`.

## Goals / Non-Goals

**Goals:**
- Lower the memory floor on small hosts with one env var; change nothing at the default.

**Non-Goals:**
- No thread count or timeout variable: the pins depend on them.
- No `--preload`: Python's reference counting dirties most shared pages after fork, so the saving is small and it changes how the warm-up block and DB connections are set up at boot.
- No automatic sizing from CPU count or memory.

## Decisions

- **Validated in the entrypoint, in POSIX `sh`.** `WEB_WORKERS="${WEB_WORKERS:-3}"`, then a `case` that accepts only `1`–`8` and otherwise prints `[cinedb] WEB_WORKERS must be a whole number from 1 to 8 (got …)` to stderr and exits 1, before `migrate`. gunicorn's own error for `--workers abc` is a traceback; a named message is what the other fail-closed settings give. Alternative: validate in `settings.py`; rejected, settings don't own gunicorn and `runserver` never reads it.
- **Upper bound 8.** Each worker can hold 8 kept DB connections plus the warm-up's; 8 × 8 = 64 stays under PostgreSQL's default `max_connections` of 100 with room for `manage.py` commands. A higher count needs a database change first, which is out of scope.
- **Compose passes it like `TRUSTED_PROXY_COUNT`.** `WEB_WORKERS: "${WEB_WORKERS:-3}"` under the backend's `environment`, so it is set from the shell or the root `.env`, not `.env.docker` (which holds secrets).
- **Tests stay static.** No Docker on the dev machine: `test_startup_warmup` checks the gunicorn line uses `--workers "$WEB_WORKERS"` and keeps literal `--threads`/`--timeout`; a new test runs the entrypoint's validation snippet through `sh` (skipped where no `sh` exists) for 1, 8, blank, 0, 9 and `three`. CI's `docker` job starts the real image at the default.

## Risks / Trade-offs

- [One worker means one process: a crashed worker briefly drops every request until gunicorn restarts it] → documented as the trade for a small host; the default stays 3.
- [The 173 MB figure was measured on Windows, not in the Linux image] → the order of magnitude is what decides the idea; the README states it as approximate.
