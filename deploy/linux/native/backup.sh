#!/usr/bin/env bash
set -Eeuo pipefail
[[ $(id -u) == 0 ]] || { echo 'Run as root.' >&2; exit 1; }
systemctl is-active --quiet freelimeira-native && { echo 'Stop the app before backup to freeze database and photos.' >&2; exit 1; }
umask 077
dir=$(mktemp -d /var/backups/freelimeira-native/.stage.XXXXXX)
trap 'rm -rf -- "$dir"' EXIT
archive="/var/backups/freelimeira-native/backup-$(date -u +%Y%m%dT%H%M%SZ).tar.gz"
[[ ! -e $archive ]] || exit 1
runuser -u postgres -- pg_dump -Fc freelimeira_native > "$dir/database.dump"
mkdir "$dir/photos"
cp -a /var/lib/freelimeira-native/photos/. "$dir/photos/"
tar -czf "$archive" -C "$dir" database.dump photos
(cd "$(dirname "$archive")" && sha256sum "$(basename "$archive")" > "$(basename "$archive").sha256")
echo "Backup created: $archive"
