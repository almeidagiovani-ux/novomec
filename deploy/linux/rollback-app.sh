#!/usr/bin/env bash
set -Eeuo pipefail

if [[ "$(id -u)" -ne 0 ]]; then echo "Run as root." >&2; exit 1; fi
if [[ ! "${RELEASE_TAG:-}" =~ ^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$ ]]; then echo "Set RELEASE_TAG to the retained prior image tag." >&2; exit 2; fi
if [[ "${MIGRATIONS_BACKWARD_COMPATIBLE:-}" != "true" ]]; then
  echo "Refusing app rollback until the operator confirms the applied migrations are backward-compatible." >&2
  exit 1
fi

release_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
export FREELIMEIRA_APP_ENV_FILE="${FREELIMEIRA_APP_ENV_FILE:-/etc/freelimeira/app.env}"
export FREELIMEIRA_DB_ENV_FILE="${FREELIMEIRA_DB_ENV_FILE:-/etc/freelimeira/db.env}"
export FREELIMEIRA_DATA_DIR="${FREELIMEIRA_DATA_DIR:-/var/lib/freelimeira}"
docker compose -f "$release_root/deploy/linux/compose.yml" up -d --no-deps --wait app
curl --fail --silent --show-error --max-time 10 http://127.0.0.1:3000/api/health >/dev/null
echo "Previous application image restored; database was not changed or restored."
