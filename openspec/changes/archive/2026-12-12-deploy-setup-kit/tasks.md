## 1. Setup script

- [x] 1.1 `scripts/setup.py` (stdlib): prompts (host, TLS yes/no, TMDB key, mail SMTP or console, registration), generated secrets, self-checks, refuses existing files, `0o600` writes, root `.env` `SITE_HOST` line, no secret printed; `--non-interactive --answers <json>`.
- [x] 1.2 Backend test: run the script non-interactively into a temporary folder, load the written `.env.docker` into the settings with `DEBUG` off (the `test_settings_fail_closed.py` way) and expect no configuration error; a second run refuses; output contains no generated value.

## 2. TLS front

- [x] 2.1 `settings.py`: `TRUST_FORWARDED_PROTO` via `_env_bool`, setting `SECURE_PROXY_SSL_HEADER`; `backend/.env.example` entry with its warning; `test_settings_fail_closed.py` cases (unset → no header trusted, on → trusted).
- [x] 2.2 `docker-compose.tls.yml` (Caddy pinned by digest, ports 80/443, volumes, `frontend.ports: !reset []`, backend `TRUSTED_PROXY_COUNT: 2`, `TRUST_FORWARDED_PROTO: "true"`) and `Caddyfile` (`{$SITE_HOST}` → `reverse_proxy frontend:80`, no `encode`, no `trusted_proxies`).
- [x] 2.3 `test_compose_config.py`: Caddy digest, nginx ports reset, proxy count 2, trust only in the TLS file.

## 3. Checks and docs

- [x] 3.1 Run the changed backend test files. The TLS overlay can't run on the dev machine (no Docker) and needs a public host name: say so when reporting; `compose-stack-smoke`'s job can add a `docker compose ... config` parse of the overlay. (2026-12-12: test_setup_script, test_settings_fail_closed, test_compose_config, test_app_config pass; overlay checked only by the CI parse step.)
- [x] 3.2 README "Deploying" guide: setup script, plain or TLS start, Compose ≥ 2.24, ports 80/443, the trust warning; `docs/ARCHITECTURE.md` (why an overlay and not a profile).
- [x] 3.3 CLAUDE.md (Docker production stack: the setup script, the TLS overlay as the only place `TRUST_FORWARDED_PROTO` is on), CHANGELOG.
