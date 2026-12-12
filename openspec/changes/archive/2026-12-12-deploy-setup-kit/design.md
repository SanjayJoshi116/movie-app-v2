## Context

`docker-compose.yml` reads `.env.docker` (backend) and `.env.db` (`POSTGRES_PASSWORD` only, shared with the backend); both are untracked, with `backend/.env.example` and `.env.db.example` as templates. With `DEBUG` off the backend refuses to start on a weak `SECRET_KEY` or non-blank `JWT_SIGNING_KEY` (W009: under 50 characters, under 5 distinct, or `django-insecure-`), without `TMDB_API_KEY`, an explicit `EMAIL_BACKEND`, an absolute `FRONTEND_URL`, valid Fernet `TMDB_SESSION_KEYS`, or a non-wildcard `ALLOWED_HOSTS` (which must include `localhost` for the compose healthcheck). nginx publishes 80 and 3000, maps `X-Forwarded-Proto` to exactly `https`/`http`, sends HSTS only when it is `https`, and Django sets no `SECURE_PROXY_SSL_HEADER` (CLAUDE.md: don't trust it until the proxy in front overwrites it). `TRUSTED_PROXY_COUNT` defaults to 1 in compose. The deploy host may have only Docker, not Node; Python 3 is on virtually every Linux server.

## Goals / Non-Goals

**Goals:**
- A first deploy needs one script run and, for HTTPS, one extra `-f` flag.

**Non-Goals:**
- Backups (`instance-backups`), image publishing (dropped, 234), managing DNS or firewalls.

## Decisions

- **`scripts/setup.py`, stdlib only.** `secrets.token_urlsafe(64)` for `SECRET_KEY` (W009-strong by construction), `JWT_SIGNING_KEY` left blank (means `SECRET_KEY`, the documented default), `base64.urlsafe_b64encode(os.urandom(32))` for the Fernet key (no `cryptography` import needed), `secrets.token_urlsafe(32)` for `POSTGRES_PASSWORD`. Prompts (`input`, `getpass` for the TMDB key and SMTP password): host name → `ALLOWED_HOSTS=<host>,localhost` and `FRONTEND_URL=https://<host>` (or `http://` when the operator says no TLS); mail: SMTP (host, port, user, password, from) or console (`EMAIL_BACKEND=…console…`, printed warning that mail goes to the log); registration `open`/`closed`. `--non-interactive` with `--answers <json>` for the test. Refuses when either file exists. Writes with `os.open(..., 0o600)` where supported. Runs on the host (`python3 scripts/setup.py`); the guide gives a Docker one-liner with the pinned Python image for hosts without Python.
  - Self-check: before writing, the script applies the same rules (W009 length/distinct/prefix, Fernet key decodes to 32 bytes, URL absolute) through its own small copies; the backend test then loads the written file into the real settings, so the copies can't drift unnoticed.
- **TLS overlay, not a profile.** `docker-compose.tls.yml` used as `docker compose -f docker-compose.yml -f docker-compose.tls.yml up -d`: adds `caddy` (`caddy:<version>-alpine@sha256:…`, ports 80/443, `Caddyfile` mounted read-only, `caddy_data`/`caddy_config` volumes), sets `frontend.ports: !reset []` so nginx has no published port (Compose ≥ 2.24), sets backend `TRUSTED_PROXY_COUNT: 2` and `TRUST_FORWARDED_PROTO: "true"`. A profile can't remove nginx's ports, which is the condition for trusting the header.
- **Caddyfile.** `{$SITE_HOST} { reverse_proxy frontend:80 }`. No `encode` (nginx already gzips static and must not compress `/api/`). Caddy's `reverse_proxy` sets `X-Forwarded-Proto` from its own connection and replaces client `X-Forwarded-For` unless `trusted_proxies` is set, which it isn't: so the client can't forge either. `SITE_HOST` comes from the root `.env` the setup script also writes (one line), read by compose's interpolation.
- **`TRUST_FORWARDED_PROTO`.** `_env_bool("TRUST_FORWARDED_PROTO", False)` → `SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")`. Added to `backend/.env.example` (`test_app_config.py`) with the warning that it's only safe behind a proxy that overwrites the header. Not required with `DEBUG` off, so no CI placeholder.
- **HSTS** already follows from nginx's map once Caddy sends `https`; no nginx change.

## Risks / Trade-offs

- [Compose older than 2.24] → `!reset` fails to parse with a clear error; the guide states the minimum and how to check it.
- [Ports 80/443 needed for ACME] → Documented; Caddy's own logs explain a failed challenge.
- [Operator keeps nginx's ports via another override] → The trust setting would then be forgeable; the guide and the `.env.example` comment say it, and the TLS file is the only shipped place it's on.
- [Script's rule copies drift from settings] → The backend test loads the generated file through the real settings.
