#!/usr/bin/env bash
set -Eeuo pipefail
[[ $(id -u) == 0 ]] || { echo 'Run as root.' >&2; exit 1; }
getent passwd freelimeira >/dev/null || useradd --system --user-group --home-dir /nonexistent --shell /sbin/nologin freelimeira
install -d -o root -g root -m 0755 /opt/freelimeira-native /opt/freelimeira-native/releases
install -d -o root -g root -m 0700 /etc/freelimeira-native /var/backups/freelimeira-native
install -d -o freelimeira -g freelimeira -m 0750 /var/lib/freelimeira-native/photos /var/cache/freelimeira-native
if [[ ! -e /etc/freelimeira-native/app.env ]]; then install -o root -g root -m 0600 "$(dirname "$0")/app.env.example" /etc/freelimeira-native/app.env; fi
echo 'Directories and protected example created. Existing files were preserved.'
