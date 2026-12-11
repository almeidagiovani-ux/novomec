#!/usr/bin/env bash
set -Eeuo pipefail

if [[ "$(id -u)" -ne 0 ]]; then echo "Run as root to write isolated restore files." >&2; exit 1; fi
if [[ $# -ne 2 ]]; then echo "Usage: bash deploy/linux/restore-verify.sh <backup.tar.gz> <new-restore-name>" >&2; exit 2; fi
archive="$(realpath "$1")"
target_db="$2"
if [[ ! "$target_db" =~ ^freelimeira_restore_[A-Za-z0-9_]{1,32}$ ]]; then echo "Restore database name must start with freelimeira_restore_." >&2; exit 2; fi
if [[ ! -f "$archive" || ! -f "$archive.sha256" ]]; then echo "Backup or its checksum file is missing." >&2; exit 1; fi
(cd "$(dirname "$archive")" && sha256sum --strict -c "$(basename "$archive").sha256" >/dev/null)
python3 "$(dirname "$0")/archive-check.py" backup "$archive"

release_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
compose_file="$release_root/deploy/linux/compose.yml"
data_root="${FREELIMEIRA_DATA_DIR:-/var/lib/freelimeira}"
if [[ -z "${RELEASE_TAG:-}" && -f "$data_root/current-release" ]]; then
  RELEASE_TAG="$(<"$data_root/current-release")"
fi
if [[ ! "${RELEASE_TAG:-}" =~ ^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$ ]]; then
  echo "Set RELEASE_TAG to the current verified release before restoring." >&2
  exit 2
fi
temporary="$(mktemp -d "${TMPDIR:-/tmp}/freelimeira-restore.XXXXXX")"
photo_target="$data_root/restore-$target_db-photos"
trap 'rm -rf -- "$temporary"' EXIT
umask 077
tar -xzf "$archive" -C "$temporary" database.dump photos
if [[ -e "$photo_target" ]]; then echo "Isolated photo restore path already exists; refusing to overwrite." >&2; exit 1; fi

export FREELIMEIRA_APP_ENV_FILE="${FREELIMEIRA_APP_ENV_FILE:-/etc/freelimeira/app.env}"
export FREELIMEIRA_DB_ENV_FILE="${FREELIMEIRA_DB_ENV_FILE:-/etc/freelimeira/db.env}"
export FREELIMEIRA_DATA_DIR="$data_root"
docker compose -f "$compose_file" exec -T db sh -ec 'PGPASSWORD="$POSTGRES_PASSWORD" exec createdb -h 127.0.0.1 -U "$POSTGRES_USER" -O "$APP_DB_USER" "$1"' sh "$target_db"
docker compose -f "$compose_file" exec -T db sh -ec 'PGPASSWORD="$APP_DB_PASSWORD" exec pg_restore -h 127.0.0.1 -U "$APP_DB_USER" --no-owner --dbname="$1"' sh "$target_db" < "$temporary/database.dump"
install -d -o 10001 -g 10001 -m 0750 "$photo_target"
cp -a "$temporary/photos/." "$photo_target/"
chown -R 10001:10001 "$photo_target"
echo "Restored into isolated database $target_db and $photo_target. The live DATABASE_URL, database, and photos were not changed. Review first; cutover remains a separate operator action."
