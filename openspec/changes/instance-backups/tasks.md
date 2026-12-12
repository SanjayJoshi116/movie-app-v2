## 1. Backup service

- [ ] 1.1 `backup/backup.sh` (`loop`/`once`): validate interval and retention, `PGPASSWORD` from `POSTGRES_PASSWORD`, `.partial` folder then rename, `pg_dump -Fc` and media `tar.gz`, retention after success only, `[backup]` log lines with no secret.
- [ ] 1.2 `backup/restore.sh <timestamp>`: refuse a missing or partial backup, `pg_restore --clean --if-exists --no-owner`, media extract.
- [ ] 1.3 `docker-compose.yml`: `backup` service (db's pinned image, `.env.db` only, media read-only, `backups` volume, after db healthy).
- [ ] 1.4 `test_compose_config.py`: same image reference as `db`, only `.env.db`, media `:ro`, `backups` volume declared; run `backup.sh`'s validation block through `sh` like `test_startup_warmup` does for `WEB_WORKERS` (skipped where `sh` is missing).

## 2. CI drill

- [ ] 2.1 In the `docker` job after the stack check: seed, record counts, backup once, stop backend, recreate the database, restore, start, compare counts and sign in. (Needs `compose-stack-smoke` applied first.)

## 3. Checks and docs

- [ ] 3.1 Run `test_compose_config.py`; `bash -n` / `sh -n` the scripts. The service and drill run only in CI (no Docker here): say so when reporting.
- [ ] 3.2 README: backup settings, on-demand backup, restore steps, copying backups off the host; `docs/ARCHITECTURE.md` (same image, folder-per-backup with `.partial`).
- [ ] 3.3 CLAUDE.md (Docker production stack: the backup service gets only `.env.db`, same image as db; a new volume holding user data joins the backup), CHANGELOG.
