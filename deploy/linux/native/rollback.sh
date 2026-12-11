#!/usr/bin/env bash
set -Eeuo pipefail
[[ $(id -u) == 0 && $# == 1 && ${MIGRATIONS_BACKWARD_COMPATIBLE:-} == true ]] || { echo 'Usage: sudo MIGRATIONS_BACKWARD_COMPATIBLE=true bash rollback.sh RELEASE_TAG after compatibility review.' >&2; exit 2; }
tag=$1
[[ $tag =~ ^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$ ]] || exit 2
dir="/opt/freelimeira-native/releases/$tag"
[[ -f $dir/.next-release/standalone/server.js ]] || exit 1
systemctl stop freelimeira-native
ln -s "$dir" /opt/freelimeira-native/current.new
mv -Tf /opt/freelimeira-native/current.new /opt/freelimeira-native/current
systemctl start freelimeira-native
curl -fsS --retry 8 --retry-delay 2 --retry-connrefused http://127.0.0.1:3181/api/health >/dev/null
echo 'Previous app started. Schema was not rolled back.'
