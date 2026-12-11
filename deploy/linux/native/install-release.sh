#!/usr/bin/env bash
set -Eeuo pipefail
[[ $(id -u) == 0 && $# == 3 ]] || { echo 'Usage: sudo bash install-release.sh ARCHIVE TAG SHA256' >&2; exit 2; }
archive=$(realpath "$1")
tag=$2
digest=$3
[[ $tag =~ ^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$ && $digest =~ ^[a-fA-F0-9]{64}$ ]] || exit 2
actual=$(sha256sum "$archive" | awk '{print $1}')
[[ ${actual,,} == ${digest,,} ]] || { echo 'SHA-256 mismatch.' >&2; exit 1; }
python3 "$(dirname "$0")/../archive-check.py" release "$archive"
dir="/opt/freelimeira-native/releases/$tag"
[[ ! -e $dir ]] || { echo 'Release already exists.' >&2; exit 1; }
install -d -o root -g root -m 0755 "$dir"
tar --no-same-owner --no-same-permissions -xzf "$archive" -C "$dir"
(cd "$dir" && sha256sum --strict -c SOURCE-MANIFEST.sha256 >/dev/null)
echo "Verified source installed: $dir"
