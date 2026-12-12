#!/bin/sh
# instance-backups: restore one backup, with the backend stopped:
#   docker compose stop backend
#   docker compose --profile restore run --rm restore <timestamp>
#   docker compose start backend
# (the `restore` service: the db's image, .env.db, the photos writable, the
# backups read-only). Replaces the database's contents and the uploads with
# the backup's. The backend's entrypoint migrates on start if the backup
# predates the image.
set -u
stamp="${1:-}"
BACKUPS="${BACKUPS_DIR:-/backups}"
MEDIA="${MEDIA_DIR:-/media}"
export PGPASSWORD="${POSTGRES_PASSWORD:-}"

case "$stamp" in
  ''|*/*|*.partial|.*) echo "[restore] usage: restore.sh <timestamp> (one of: $(ls "$BACKUPS" 2>/dev/null | grep -v '\.partial$' | tr '\n' ' '))" >&2; exit 2 ;;
esac
dir="$BACKUPS/$stamp"
if [ ! -f "$dir/db.dump" ] || [ ! -f "$dir/media.tar.gz" ]; then
  echo "[restore] no complete backup $stamp in $BACKUPS" >&2
  exit 1
fi

if [ ! -w "$MEDIA" ]; then
  echo "[restore] $MEDIA is read-only; nothing was changed (run it as the restore service)" >&2
  exit 1
fi

# Empty the schema rather than `pg_restore --clean`, which drops only what the
# dump holds: tables from migrations newer than the backup would survive while
# django_migrations went back, and the backend's migrate would then fail.
psql -v ON_ERROR_STOP=1 -q -d "${PGDATABASE:-cinedb}" \
  -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;" || {
  echo "[restore] failed: empty the database" >&2; exit 1; }
pg_restore --no-owner -d "${PGDATABASE:-cinedb}" "$dir/db.dump" || {
  echo "[restore] failed: pg_restore" >&2; exit 1; }
find "$MEDIA" -mindepth 1 -delete && tar -xzf "$dir/media.tar.gz" -C "$MEDIA" || {
  echo "[restore] failed: media" >&2; exit 1; }
echo "[restore] done: $stamp"
