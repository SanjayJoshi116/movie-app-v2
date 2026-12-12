## 1. Stack check

- [x] 1.1 `.github/ci/compose.ci.yml`: CI image tags on `backend`/`frontend`, console mail backend, `ALLOWED_HOSTS=localhost`, `FRONTEND_URL=http://localhost`.
- [x] 1.2 `.github/scripts/smoke-stack.sh`: register, sign in, add and read back a watchlist title, `/api/` security headers and no `Content-Encoding` (the `/static/` cache header is left to `smoke-frontend.sh`, which checks the same image); clear failure lines, no token printed.
- [x] 1.3 `ci.yml` `docker` job: write `.env.docker`/`.env.db` from generated values, `docker compose up -d --no-build --wait --wait-timeout 300` with `COMPOSE_FILE=docker-compose.yml:.github/ci/compose.ci.yml` at job level, run the script, print `docker compose logs` on failure, `down -v` at the end.

## 2. Upgrade check

- [x] 2.1 Resolve the base sha (PR base or `github.event.before`; skip with a log line when empty, all zeros, or without `seed_demo`), check it out in a worktree, build `cinedb-backend:base` with the backend cache scope.
- [x] 2.2 Start the base stack (own project name), `seed_demo` through stdin, record the demo account's counts through the API.
- [x] 2.3 Swap in `cinedb-backend:ci` on the same volume, wait, rerun `smoke-stack.sh`, compare the counts; `down -v`.
- [x] 2.4 `timeout-minutes` 20 → 35 for the `docker` job.

## 3. Checks and docs

- [x] 3.1 `test_compose_config.py`: the override names only compose's services and only the CI image tags; the docker job's cap is still set.
- [x] 3.2 Run `test_compose_config.py`; `bash -n` both scripts. The job itself runs only in CI (no Docker on the dev machine): say so when reporting.
- [x] 3.3 CLAUDE.md (Docker production stack: the CI stack and upgrade checks, the override file), README CI section, `docs/ARCHITECTURE.md` (why the base is the change's starting commit, not a tag), BUG_BACKLOG "Deploy checks" note.
