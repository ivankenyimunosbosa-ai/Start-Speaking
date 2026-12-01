#!/bin/sh
set -eu

write_backup() {
  umask 077
  mkdir -p /backups
  stamp=$(date -u +%Y%m%dT%H%M%SZ)
  file="/backups/start-speaking-$stamp.dump"
  if ! pg_dump --format=custom --file="$file.partial" "$PGDATABASE" || ! pg_restore --list "$file.partial" >/dev/null; then
    rm -f -- "$file.partial"
    return 1
  fi
  mv "$file.partial" "$file"
  find /backups -maxdepth 1 -type f -name 'start-speaking-*.dump' -mtime "+${BACKUP_RETENTION_DAYS:-14}" -exec rm -- {} \;
  printf 'Backup verified: %s\n' "$file"
}

if [ "${1:-}" = once ]; then
  write_backup
else
  while :; do
    write_backup || printf 'Backup failed at %s\n' "$(date -u)" >&2
    sleep "${BACKUP_INTERVAL_SECONDS:-86400}"
  done
fi
