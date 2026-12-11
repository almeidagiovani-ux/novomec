#!/usr/bin/env bash
set -Eeuo pipefail

if [[ "$(id -u)" -ne 0 ]]; then echo "Run as root to read protected persistent data." >&2; exit 1; fi
release_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
compose_file="$release_root/deploy/linux/compose.yml"
app_env="${FREELIMEIRA_APP_ENV_FILE:-/etc/freelimeira/app.env}"
db_env="${FREELIMEIRA_DB_ENV_FILE:-/etc/freelimeira/db.env}"
data_root="${FREELIMEIRA_DATA_DIR:-/var/lib/freelimeira}"
backup_root="${FREELIMEIRA_BACKUP_DIR:-/var/backups/freelimeira}"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
archive="$backup_root/freelimeira-$stamp.tar.gz"
if [[ -z "${RELEASE_TAG:-}" && -f "$data_root/current-release" ]]; then
  RELEASE_TAG="$(<"$data_root/current-release")"
fi
if [[ ! "${RELEASE_TAG:-}" =~ ^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$ ]]; then
  echo "Set RELEASE_TAG to the current verified release before backing up." >&2
  exit 2
fi
temporary="$(mktemp -d "${TMPDIR:-/tmp}/freelimeira-backup.XXXXXX")"
app_was_running=false
app_stopped_for_backup=false
cleanup() {
  local result=$?
  trap - EXIT
  if [[ "$app_stopped_for_backup" == true ]]; then
    if ! docker compose -f "$compose_file" start --wait app >/dev/null; then
      echo "Backup finished, but the app did not return healthy; inspect the app container before accepting traffic." >&2
      result=1
    fi
  fi
  rm -rf -- "$temporary"
  exit "$result"
}
trap cleanup EXIT
umask 077
install -d -o root -g root -m 0700 "$backup_root" "$temporary/photos"

if [[ -e "$archive" ]]; then echo "Backup path already exists; refusing to overwrite." >&2; exit 1; fi
export FREELIMEIRA_APP_ENV_FILE="$app_env" FREELIMEIRA_DB_ENV_FILE="$db_env" FREELIMEIRA_DATA_DIR="$data_root"

if [[ -n "$(docker compose -f "$compose_file" ps --status running --quiet app)" ]]; then
  app_was_running=true
fi
if [[ "$app_was_running" == true ]]; then
  app_stopped_for_backup=true
  docker compose -f "$compose_file" stop --timeout 60 app
fi

docker compose -f "$compose_file" exec -T db sh -ec 'PGPASSWORD="$POSTGRES_PASSWORD" exec pg_dump -h 127.0.0.1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$temporary/database.dump"
if [[ -d "$data_root/photos" ]]; then cp -a "$data_root/photos/." "$temporary/photos/"; fi
tar --numeric-owner --owner=0 --group=0 -czf "$archive" -C "$temporary" database.dump photos
chmod 0600 "$archive"
(cd "$backup_root" && sha256sum "$(basename "$archive")" > "$(basename "$archive").sha256")
chmod 0600 "$archive.sha256"
echo "Created protected database/photo backup with the app paused during the snapshot: $archive"
