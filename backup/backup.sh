#!/bin/sh
# instance-backups: the database and the uploaded photos, on an interval.
#   sh /backup/backup.sh loop   # the backup service's entrypoint
#   sh /backup/backup.sh once   # on demand: docker compose exec backup sh /backup/backup.sh once
# One backup = one folder, /backups/<UTC timestamp>/ with db.dump (pg_dump -Fc)
# and media.tar.gz, written under <timestamp>.partial/ and renamed only when
# both finished, so a half backup is never counted, kept or restored. Older
# backups beyond BACKUP_KEEP are removed only after a new one completed.
# Runs in the db's own image (pg_dump, tar, sh) with only .env.db.
set -u

# >>> BACKUP_SETTINGS
BACKUP_INTERVAL_HOURS="${BACKUP_INTERVAL_HOURS:-24}"
BACKUP_KEEP="${BACKUP_KEEP:-7}"
# A whole number from 1 to $3, no sign or leading zero, else stop naming $1.
check_range() {
  case "$2" in
    ''|*[!0-9]*|0*) ;;
    *) [ "$2" -le "$3" ] && return 0 ;;
  esac
  echo "[backup] $1 must be a whole number from 1 to $3 (got '$2')" >&2
  exit 1
}
check_range BACKUP_INTERVAL_HOURS "$BACKUP_INTERVAL_HOURS" 168
check_range BACKUP_KEEP "$BACKUP_KEEP" 365
# <<< BACKUP_SETTINGS

BACKUPS="${BACKUPS_DIR:-/backups}"
MEDIA="${MEDIA_DIR:-/media}"
export PGPASSWORD="${POSTGRES_PASSWORD:-}"

fail() {
  echo "[backup] failed: $1" >&2
  rm -rf "$partial"
  return 1
}

backup_once() {
  stamp="$(date -u +%Y%m%dT%H%M%SZ)"
  partial="$BACKUPS/$stamp.partial"
  mkdir -p "$partial" || fail "create $partial" || return
  pg_dump -Fc -f "$partial/db.dump" || fail "pg_dump" || return
  # An empty archive when the photos folder doesn't exist yet.
  if [ -d "$MEDIA" ]; then set -- -C "$MEDIA" .; else set -- -T /dev/null; fi
  tar -czf "$partial/media.tar.gz" "$@" || fail "media archive" || return
  mv "$partial" "$BACKUPS/$stamp" || fail "rename" || return
  echo "[backup] done: $stamp ($(du -sh "$BACKUPS/$stamp" | cut -f1))"
  prune
}

# A container (re)start backs up only once the newest complete backup is an
# interval old: deploys and reboots must not take extra backups, each of which
# would prune an older one.
wait_until_due() {
  newest=$(find "$BACKUPS" -mindepth 1 -maxdepth 1 -type d -name '[0-9]*Z' | sort | tail -n 1)
  [ -n "$newest" ] || return 0
  age=$(( $(date +%s) - $(stat -c %Y "$newest") ))
  remaining=$(( BACKUP_INTERVAL_HOURS * 3600 - age ))
  [ "$remaining" -gt 0 ] || return 0
  echo "[backup] newest backup $(basename "$newest") is ${age}s old; next in ${remaining}s"
  sleep "$remaining"
}

# Completed backups only (no .partial), oldest first; keep the newest BACKUP_KEEP.
prune() {
  count=$(find "$BACKUPS" -mindepth 1 -maxdepth 1 -type d -name '[0-9]*Z' | wc -l)
  excess=$((count - BACKUP_KEEP))
  [ "$excess" -gt 0 ] || return 0
  find "$BACKUPS" -mindepth 1 -maxdepth 1 -type d -name '[0-9]*Z' | sort | head -n "$excess" | while read -r old; do
    rm -rf "$old" && echo "[backup] removed: $(basename "$old")"
  done
}

case "${1:-}" in
  once)
    backup_once
    ;;
  loop)
    echo "[backup] every ${BACKUP_INTERVAL_HOURS}h, keeping ${BACKUP_KEEP}"
    # Leftovers of a run killed mid-way are never complete backups.
    rm -rf "$BACKUPS"/*.partial
    wait_until_due
    while :; do
      backup_once || true
      sleep $((BACKUP_INTERVAL_HOURS * 3600))
    done
    ;;
  *)
    echo "usage: backup.sh loop|once" >&2
    exit 2
    ;;
esac
