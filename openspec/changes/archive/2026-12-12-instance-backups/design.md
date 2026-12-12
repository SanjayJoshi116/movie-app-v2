## Context

`docker-compose.yml`'s `db` uses `postgres:15.19-alpine3.24@sha256:…` with `.env.db` (`POSTGRES_PASSWORD` only), database `cinedb`, user `postgres`, volume `pgdata`; the backend writes avatars to `media_data` (`/app/media`). CLAUDE.md: the db container receives only its own secret; base images are pinned by digest and `test_compose_config.py` checks it. `compose-stack-smoke` (proposed) adds a CI job that runs the stack and seeds a demo library with `seed_demo`. No Docker on the dev machine.

## Goals / Non-Goals

**Goals:**
- Unattended instance backups with retention, a tested restore.

**Non-Goals:**
- Off-host copies (documented, operator's tool of choice), point-in-time recovery (WAL archiving), encryption at rest of the dumps.

## Decisions

- **Same image, shell loop.** `backup` service: `image:` the db's exact pinned reference (it has `pg_dump`, `pg_restore`, `tar`, `sh`), `env_file: .env.db`, `environment: PGHOST=db PGUSER=postgres PGDATABASE=cinedb BACKUP_INTERVAL_HOURS=${BACKUP_INTERVAL_HOURS:-24} BACKUP_KEEP=${BACKUP_KEEP:-7}`, `PGPASSWORD` set inside the script from `POSTGRES_PASSWORD`, `entrypoint: ["sh", "/backup/backup.sh", "loop"]`, volumes `./backup:/backup:ro`, `media_data:/media:ro`, `backups:/backups`, `depends_on: db: service_healthy`, `restart: unless-stopped`.
- **One backup = one folder.** `/backups/<UTC timestamp>/` with `db.dump` (`pg_dump -Fc`) and `media.tar.gz`, written under `<ts>.partial/` and renamed when both finished, so a half backup is never counted or restored. Retention lists completed folders, sorted, and removes beyond `BACKUP_KEEP` only after a success. Failures log `[backup] failed: <step>` and exit the iteration, not the loop. Interval validated like `WEB_WORKERS` (whole hours 1–168, keep 1–365), refusing other values at start.
- **On demand.** `docker compose exec backup sh /backup/backup.sh once`.
- **Restore.** `backup/restore.sh <timestamp>` run with `docker compose run --rm backup sh /backup/restore.sh <ts>` while `backend` is stopped (`docker compose stop backend`): `pg_restore --clean --if-exists --no-owner -d cinedb`, and the media archive extracted into a writable `media_data` mount for that run only (`-v media_data:/media` override in the documented command; the service's own mount stays read-only). Then `docker compose start backend` (its entrypoint migrates if the backup predates the image).
- **CI drill** (after the stack check in `compose-stack-smoke`'s job): seed with `seed_demo`, record counts, `backup.sh once`, `stop backend`, drop and recreate the database (`dropdb`/`createdb` through the backup container), restore, `start backend`, wait healthy, compare counts and sign in.

## Built (2026-12-12)

- Restore runs as its own `restore` service (`profiles: ["restore"]`, media writable, backups read-only): `docker compose --profile restore run --rm restore <ts>`. A `run -v media_data:/media` override would need the project-prefixed volume name, which differs per checkout folder.
- Restore drops and recreates the `public` schema, then `pg_restore --no-owner`, instead of `--clean --if-exists`: `--clean` drops only what the dump holds, so after an upgrade tables from newer migrations survived beside an older `django_migrations` and `migrate` failed (code review).
- A container start sleeps until the newest complete backup is an interval old (`wait_until_due`, its folder mtime), so restarts don't take extra backups that prune older ones (code review).
- The CI drill uses `dropdb --force` (PostgreSQL 13+) and restarts backend and frontend with `up --wait`.

## Risks / Trade-offs

- [Backups on the same disk] → README: copy `/backups` off the host (`docker run --rm -v cinedb_backups:/b … tar` or rsync of the volume path).
- [Dump during writes] → `pg_dump` takes a consistent snapshot; the media archive may miss an avatar uploaded mid-run, which the next backup catches.
- [Large instances] → Custom-format dumps are compressed; sizes for a hobby instance are megabytes.
