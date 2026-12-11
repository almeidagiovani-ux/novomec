#!/usr/bin/env bash
set -Eeuo pipefail
[[ $(id -u) == 0 && $# == 2 ]] || { echo 'Usage: sudo bash restore-verify.sh BACKUP.tar.gz freelimeira_restore_NAME' >&2; exit 2; }
archive=$(realpath "$1")
target=$2
[[ $target =~ ^freelimeira_restore_[a-z0-9_]{1,32}$ && -f "$archive.sha256" ]] || exit 2
(cd "$(dirname "$archive")" && sha256sum --strict -c "$(basename "$archive").sha256")
python3 "$(dirname "$0")/../archive-check.py" backup "$archive"
destination="/var/lib/freelimeira-native/$target-photos"
[[ ! -e $destination ]] || { echo 'Restore destination exists.' >&2; exit 1; }
tmp=$(mktemp -d /var/backups/freelimeira-native/.restore.XXXXXX)
trap 'rm -rf -- "$tmp"' EXIT
tar --no-same-owner --no-same-permissions -xzf "$archive" -C "$tmp"
runuser -u postgres -- createdb -O freelimeira_native "$target"
runuser -u postgres -- pg_restore --no-owner --role=freelimeira_native -d "$target" < "$tmp/database.dump"
install -d -o freelimeira -g freelimeira -m 0750 "$destination"
cp -a "$tmp/photos/." "$destination/"
chown -R freelimeira:freelimeira "$destination"
echo "Restored in isolated database $target and photos $destination; live app was not switched."
