## Why

A first real deploy has to fill in `.env.docker` and `.env.db` by hand: six values the backend refuses to start without, three of them secrets with strength rules (`SECRET_KEY` past Django's W009 check, a Fernet `TMDB_SESSION_KEYS` key, a database password). And the stack serves plain HTTP only: nothing in it terminates TLS, so HSTS is never sent and Django can't safely be told a request was secure (idea 76, parts 1 and 3, with 236).

## What Changes

- `scripts/setup.py` (Python standard library only) asks for the TMDB key, the site's host name, the mail settings and the registration mode, generates every secret, and writes `.env.docker` and `.env.db`. It never overwrites an existing file, never prints a secret, and checks its own output against the backend's production rules before writing.
- An optional TLS front: `docker-compose.tls.yml` adds a Caddy service (pinned by digest) that gets and renews certificates automatically and proxies to nginx, removes nginx's own published ports so it can only be reached through Caddy, and raises the trusted proxy count to 2.
- A new backend setting, `TRUST_FORWARDED_PROTO` (off by default), sets Django's `SECURE_PROXY_SSL_HEADER`; the TLS file turns it on, because there Caddy overwrites `X-Forwarded-Proto` and nobody can reach nginx around it.
- A deploy guide in the README walks through both.

## Capabilities

### New Capabilities
_None._

### Modified Capabilities
- `container-deployment`: added: a setup script writes the deploy's settings; the stack can run behind automatic TLS; the forwarded scheme is trusted only when a TLS front overwrites it.

## Impact

- New `scripts/setup.py`, `docker-compose.tls.yml`, `Caddyfile`; `backend/cinedb/settings.py` (`TRUST_FORWARDED_PROTO` through `_env_bool`) and `backend/.env.example`.
- Tests: a backend test runs `setup.py` non-interactively into a temporary folder and loads the result through the settings' production checks; `test_compose_config.py` covers the TLS file (Caddy digest, no nginx ports, proxy count 2); `test_settings_fail_closed.py` covers the new setting.
- Requires Docker Compose 2.24 or later for the TLS file (`!reset` of nginx's ports); the guide says so.
