## Context

See proposal.md for why. The existing operator commands (`rotate_tmdb_sessions`, `prune_media_cache`, `compute_recommendations`, `create_account`) live in `userdata/management/commands/` and run in the Docker image, which carries no tests (`backend/.dockerignore`), so the command imports nothing from them. Every backend TMDB call goes through `tmdb_client` (`_request`, the shared session) and, when a caller waits on it, `call_with_deadline`. A stored session that no configured key can read decrypts to `""` (`secret_fields.decrypt_session`); `rotate_tmdb_sessions` already counts these by excluding the stored `""` and checking the decrypted value. A command's stderr bypasses `RedactingFormatter`, which is why the warm-up's error line goes through `userdata.logging.redact()`.

## Goals / Non-Goals

**Goals:**
- One command, five independent checks, a line each, an exit status scripts can read.
- Bounded: no check can hang the command (TMDB under `TMDB_CALL_DEADLINE`, SMTP under `EMAIL_TIMEOUT`).

**Non-Goals:**
- Not a startup step and not a health endpoint: compose's healthcheck stays the cheap `api/health/`.
- No fixing: it reports; `migrate`, `createcachetable` and `rotate_tmdb_sessions` remain the fixes it points to.
- No check of a user's own TMDB session against TMDB (would act as that user).

## Decisions

- **TMDB check: `GET /configuration` through `tmdb_client._get` under `call_with_deadline(…, TMDB_CALL_DEADLINE)`.** Cheapest call that needs a valid key and touches no user data. A `401` whose body has `status_code` 7 (`TMDB_INVALID_API_KEY`) prints "key refused"; any other failure prints `type(e).__name__` only, because `requests` errors carry the URL and its `api_key`. Alternative: reuse the proxy's breaker-aware path; rejected, the breaker is per process and would only add state to a one-shot command.
- **Mail check: `get_connection(fail_silently=False)`, then `open()` and `close()`.** SMTP's `open()` connects and logs in (or starts TLS) under `EMAIL_TIMEOUT` without sending. The console and locmem backends send nothing, so they print a warning rather than ok: a deploy on them never delivers reset links. Alternative: send a test mail to an address given on the command line; deferred (an optional `--send-to` could come later without changing these checks).
- **Sessions check: count, never print.** Same query as `rotate_tmdb_sessions` (rows whose stored value isn't `""`, decrypted by the field). Unreadable > 0 fails, and the line names both fixes. Zero stored sessions is ok.
- **Cache tables: from `settings.CACHES`.** For each alias whose backend is `DatabaseCache`, check `LOCATION` is in `connection.introspection.table_names()`. Under `DEBUG` the aliases are LocMem, so the line is ok with "no database caches configured". Reading the table list from settings, not a hard-coded list, keeps it right when an alias is added.
- **Migrations: `MigrationExecutor(connection).migration_plan(loader.graph.leaf_nodes())`.** Non-empty plan fails with its length.
- **Output and exit.** Each check is a function returning `(status, message)`; the command catches any exception per check (broad on purpose, with a comment: a diagnostic must report, not crash) and turns it into a failed line with the exception type. Every line goes through `redact()` before `self.stdout`/`stderr`. Exit 1 when any check failed; warnings don't change the status.

## Risks / Trade-offs

- [TMDB `/configuration` is cached at TMDB's edge and could answer while other paths fail] → it proves the key and the network path, which is what a misconfiguration breaks; path-level outages are what the proxy's `X-Cache`/breaker report.
- [The SMTP login check counts as a login on the mail account] → one connection per run, on demand only.
- [A broad per-check except could hide a programming error] → the failed line names the exception type, and the tests cover each check's real failure modes.
