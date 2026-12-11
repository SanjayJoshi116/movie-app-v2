## 1. Entrypoint and compose

- [x] 1.1 `backend/docker-entrypoint.sh`: default `WEB_WORKERS` to 3, accept only 1–8 (else a named message on stderr and exit 1, before `migrate`), and pass `--workers "$WEB_WORKERS"` to gunicorn with `--threads 8` and `--timeout 30` unchanged
- [x] 1.2 `docker-compose.yml`: `WEB_WORKERS: "${WEB_WORKERS:-3}"` in the backend's `environment`, with a comment

## 2. Tests

- [x] 2.1 `test_startup_warmup.py`: the gunicorn line reads `$WEB_WORKERS` and still has literal threads and timeout; the validation snippet run through `sh` accepts 1 and 8 and blank (→ 3), refuses 0, 9 and `three` (skip without `sh`)
- [x] 2.2 `test_compose_config.py`: compose passes `WEB_WORKERS` with default 3; run both files and `ruff check backend/`

## 3. Docs

- [x] 3.1 README (Docker setup: `WEB_WORKERS`, the ~170 MB per worker figure, when to lower it), CLAUDE.md (gunicorn line: workers from `WEB_WORKERS`, threads and timeout fixed because the pins read them), `docs/ARCHITECTURE.md` (why only the worker count, and the 1–8 bound)
