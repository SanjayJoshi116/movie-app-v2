## 1. Command

- [x] 1.1 Add `backend/userdata/management/commands/doctor.py`: five check functions returning `(status, message)` (TMDB key under `call_with_deadline` + `TMDB_CALL_DEADLINE`, mail connection open/close, session decrypt counts, database cache tables from `settings.CACHES`, unapplied migrations), one line each through `redact()`, a per-check catch that reports the exception type, exit status 1 when any check failed
- [x] 1.2 Make sure it imports nothing from tests or dev-only files (it runs in the Docker image)

## 2. Tests

- [x] 2.1 `backend/userdata/tests/test_doctor.py`: all ok → status 0; TMDB 401 code 7 → "key refused"; TMDB timeout/connection error → type only, other checks still run; error text containing an `api_key` never printed; console mail backend → warning, status unchanged; SMTP login refused (mocked) → failed; 3 unreadable sessions → counts and the fix named, no session value printed; missing cache table (prod `CACHES` override) → failed; unapplied migration (mocked plan) → failed; nothing written to the DB
- [x] 2.2 `ruff check backend/` and the new test file

## 3. Docs

- [x] 3.1 README (Docker setup and upgrading: run `docker compose exec backend python manage.py doctor` after a deploy or key change), CLAUDE.md (the command and its no-secrets rule), `docs/ARCHITECTURE.md` (why on demand, not at startup)
