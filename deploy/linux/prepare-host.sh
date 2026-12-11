#!/usr/bin/env bash
set -Eeuo pipefail

if [[ "$(id -u)" -ne 0 ]]; then
  echo "Run through sudo: bash deploy/linux/prepare-host.sh" >&2
  exit 1
fi

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
data_root="${FREELIMEIRA_DATA_DIR:-/var/lib/freelimeira}"

install -d -o root -g root -m 0750 /opt/freelimeira/releases /etc/freelimeira
install -d -o 999 -g 999 -m 0750 "$data_root/postgres"
install -d -o 10001 -g 10001 -m 0750 "$data_root/photos"
install -d -o root -g root -m 0700 /var/backups/freelimeira

for name in app db proxy; do
  target="/etc/freelimeira/${name}.env"
  source="$repo_root/deploy/linux/${name}.env.example"
  if [[ ! -e "$target" ]]; then
    install -o root -g root -m 0600 "$source" "$target"
  fi
done

echo "Host paths and placeholder environment files prepared. No app, database, proxy, or public listener was started."
echo "Replace placeholders outside the repository before running deploy.sh; keep app.env, db.env, and proxy.env mode 0600."
