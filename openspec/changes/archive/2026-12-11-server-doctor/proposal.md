## Why

Startup checks that each setting is present and well-formed, never that it works. A wrong TMDB key, a wrong SMTP password, or a `TMDB_SESSION_KEYS` list missing the key the stored sessions were written with all boot cleanly. They fail later: as a 502, as an unsent reset mail (logged from a background thread), or as a user silently shown as not connected to TMDB. An operator has no way to ask "does this deploy actually work?" short of trying each feature by hand (ideas.md 165).

## What Changes

- New management command `python manage.py doctor` that runs live checks on demand and prints one line per check, with a pass/warn/fail mark:
  - TMDB answers with the configured API key, within a bounded time;
  - the configured mail backend opens a connection (or says it is the console/locmem backend, which sends nothing);
  - every stored TMDB session can be decrypted with the configured keys (counts only, never a value);
  - the database cache tables exist (production cache backends only);
  - no migration is unapplied.
- Exit status 0 when nothing failed, 1 when any check failed, so a script or CI step can use it.
- Output passes through the existing log redaction, and failures name only the error type, never a credential.
- Not a startup step: a TMDB or mail outage must not stop a boot. Runs in the Docker image (`docker compose exec backend python manage.py doctor`).

## Capabilities

### New Capabilities
- `server-doctor`: an on-demand command that checks a deploy's external services and stored state work with its configuration, without changing anything.

### Modified Capabilities
<!-- none -->

## Impact

- New `backend/userdata/management/commands/doctor.py`, using `tmdb_client` (`call_with_deadline`, `TMDB_CALL_DEADLINE`), `secret_fields`, Django's mail connection and migration executor, and `userdata.logging.redact`.
- Tests in `backend/userdata/tests/` with TMDB, mail and keys mocked.
- README (Docker setup / upgrading), CLAUDE.md, `docs/ARCHITECTURE.md`. No settings, migration, API or frontend change.
