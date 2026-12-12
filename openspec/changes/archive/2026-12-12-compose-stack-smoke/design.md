## Context

`ci.yml`'s `docker` job builds `cinedb-backend:ci` and `cinedb-frontend:ci` with `load: true`, runs `check --deploy` in the backend image, and runs `smoke-frontend.sh` against nginx alone. `docker-compose.yml` has `db` (pinned Postgres, `.env.db`), `backend` (`build:`, `.env.docker` + `.env.db`, healthcheck on `/api/health/` with a 300 s start period) and `frontend` (`build:`, ports 80 and 3000). Both env files are untracked; `.env.db.example` is the only template, and the backend's required production values (`SECRET_KEY`, `TMDB_API_KEY`, `ALLOWED_HOSTS`, `FRONTEND_URL`, `EMAIL_BACKEND`, `TMDB_SESSION_KEYS`) are restated as placeholders in the `check --deploy` step. The repository has **no git tags**, so idea 235's "previous release tag" doesn't exist; `manage.py seed_demo <user> --password-stdin` (since 0.42.0) builds a two-year library through the bulk views with no TMDB call.

## Goals / Non-Goals

**Goals:**
- The shipped stack runs end to end in CI, including gthread and the entrypoint's order.
- A migration that breaks existing data fails the change that adds it.

**Non-Goals:**
- TLS, backups (`deploy-setup-kit`, `instance-backups`), load testing (dropped, 237).
- Calling TMDB: the smoke path never needs it (watchlist writes schedule no refresh; the warm-up finds no users to warm on a new database).

## Decisions

- **Compose with an override, not a second compose file.** `.github/ci/compose.ci.yml` sets `image: cinedb-backend:ci` / `cinedb-frontend:ci` on the two built services (run with `--no-build`, so compose uses the loaded images), `EMAIL_BACKEND=django.core.mail.backends.console.EmailBackend` (registration queues a verification mail), `ALLOWED_HOSTS=localhost`, `FRONTEND_URL=http://localhost`. The job writes `.env.docker` and `.env.db` from generated values (same generators as the `check --deploy` step), so the real `docker-compose.yml` is what runs. `test_compose_config.py` checks the override names only services compose has and adds no image of its own beyond the two CI tags.
- **The checks in one script.** `.github/scripts/smoke-stack.sh <base-url>` with `curl` and `python3 -c` for JSON (both on the runner): register, login, `POST /api/watchlist/`, `GET /api/watchlist/` contains it, `X-Content-Type-Options`/`X-Frame-Options`/CSP on an `/api/` answer and no `Content-Encoding` there (BREACH rule), a hashed `/static/` file with the `immutable` cache header. Fails with the step and the response status, never printing a token. On failure the job prints `docker compose logs`.
- **Wait for health with compose itself.** `docker compose up -d --wait --wait-timeout 300`, which honours every healthcheck.
- **Upgrade base = the change's starting commit.** `github.event.pull_request.base.sha` on a PR, `github.event.before` on a push; skipped when that is empty or all zeros (a new branch) with a log line. The checkout uses `fetch-depth: 0` (or a `git fetch` of that one sha), `git worktree add`, and builds the backend from there with the same GHA cache scope (unchanged layers hit). This tests exactly the migrations the change adds, which a "last release" image wouldn't, since there are no tags.
  - Alternative: the last `Bump to` commit. Rejected: it mixes every change since that release into one check.
- **Upgrade sequence.** `docker compose -p upgrade` with the base backend tag: up, wait, `seed_demo` (password from stdin) inside the backend container, record the account's counts through the API; then `up -d --wait` with the new backend tag on the same project (same volume): its entrypoint migrates; rerun `smoke-stack.sh`, sign in as the demo account, compare counts. `seed_demo` only exists from 0.42.0; a base without it skips with a log line.
- **Time.** Two stacks plus one more backend build; `timeout-minutes` 20 → 35. Kept in the `docker` job because the loaded images don't cross jobs without an artifact upload.

## Risks / Trade-offs

- [Runner ports 80/3000] → The CI runner has them free; the override can remap if one is taken.
- [Base image build cost] → Shares the cache scope; a dependency bump makes it a full build once.
- [seed_demo changes between base and head] → The counts are read through the API from the base run, never hard-coded.
- [A base commit that doesn't build] → The step fails with "base image failed to build"; rare on `main`, which passed CI.
