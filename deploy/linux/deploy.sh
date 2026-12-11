#!/usr/bin/env bash
set -Eeuo pipefail

if [[ "$(id -u)" -ne 0 ]]; then
  echo "Run as root after host preparation: sudo RELEASE_TAG=<tag> bash deploy/linux/deploy.sh" >&2
  exit 1
fi
if [[ ! "${RELEASE_TAG:-}" =~ ^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$ ]]; then
  echo "Set RELEASE_TAG to the verified source archive identifier." >&2
  exit 2
fi

release_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
app_env="${FREELIMEIRA_APP_ENV_FILE:-/etc/freelimeira/app.env}"
db_env="${FREELIMEIRA_DB_ENV_FILE:-/etc/freelimeira/db.env}"
data_root="${FREELIMEIRA_DATA_DIR:-/var/lib/freelimeira}"
compose_file="$release_root/deploy/linux/compose.yml"

for file in "$app_env" "$db_env"; do
  if [[ ! -f "$file" || -L "$file" ]]; then echo "Required environment file is missing or not a regular file." >&2; exit 1; fi
  mode="$(stat -c '%a' "$file")"
  if (( (8#$mode & 077) != 0 )); then echo "Environment file permissions are too broad; use chmod 600." >&2; exit 1; fi
done

env_value() {
  local file="$1" key="$2"
  awk -F= -v key="$key" '$1 == key { sub(/^[^=]*=/, ""); value=$0 } END { printf "%s", value }' "$file"
}

require_exact() {
  local file="$1" key="$2" expected="$3" actual
  actual="$(env_value "$file" "$key")"
  if [[ "$actual" != "$expected" ]]; then
    echo "Environment policy check failed for $key; refusing to start this private preview." >&2
    exit 1
  fi
}

require_present() {
  local file="$1" key="$2" actual
  actual="$(env_value "$file" "$key")"
  if [[ -z "$actual" || "$actual" == *REPLACE_* || "$actual" == *URL_ENCODED_PASSWORD* ]]; then
    echo "A required value is empty or still a template in the protected environment file." >&2
    exit 1
  fi
}

for key in AUTH_SECRET AUTH_URL AUTH_GOOGLE_ID AUTH_GOOGLE_SECRET CONTACT_PHONE_ENCRYPTION_KEY DATABASE_URL; do
  require_present "$app_env" "$key"
done
require_exact "$app_env" DEMO_MODE false
require_exact "$app_env" PUBLIC_SITE_URL ""
require_exact "$app_env" WEB_PUSH_ENABLED false
require_exact "$app_env" WEB_PUSH_PUBLIC_KEY ""
require_exact "$app_env" WEB_PUSH_PRIVATE_KEY ""
require_exact "$app_env" WEB_PUSH_SUBJECT ""
require_exact "$app_env" WEB_PUSH_SUBSCRIPTION_ENCRYPTION_KEY ""
require_exact "$app_env" NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ""
require_exact "$app_env" NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID ""
require_exact "$app_env" PHONE_CONSENT_TEST_MODE false
require_present "$db_env" POSTGRES_PASSWORD
require_present "$db_env" APP_DB_PASSWORD

if [[ "$(env_value "$app_env" AUTH_URL)" != https://* ]]; then
  echo "AUTH_URL must be the approved private HTTPS origin." >&2
  exit 1
fi
if [[ "$(env_value "$app_env" DATABASE_URL)" != postgres://freelimeira_app:*@db:5432/freelimeira && "$(env_value "$app_env" DATABASE_URL)" != postgresql://freelimeira_app:*@db:5432/freelimeira ]]; then
  echo "DATABASE_URL must target the internal app role and database service." >&2
  exit 1
fi

export RELEASE_TAG
export FREELIMEIRA_APP_ENV_FILE="$app_env"
export FREELIMEIRA_DB_ENV_FILE="$db_env"
export FREELIMEIRA_DATA_DIR="$data_root"
cd "$release_root"

docker compose -f "$compose_file" build --pull db app migrate
docker compose -f "$compose_file" up -d --wait db
bash "$release_root/deploy/linux/backup.sh"
docker compose -f "$compose_file" run --rm --no-deps migrate

previous_tag=""
current_file="$data_root/current-release"
previous_file="$data_root/previous-release"
if [[ -f "$current_file" ]]; then previous_tag="$(<"$current_file")"; fi

if ! docker compose -f "$compose_file" up -d --no-deps --wait app; then
  if [[ -n "$previous_tag" && "$previous_tag" != "$RELEASE_TAG" ]]; then
    echo "Health check failed. The prior image was retained; after confirming migration compatibility, roll back the app with RELEASE_TAG=$previous_tag bash deploy/linux/rollback-app.sh" >&2
  else
    echo "Health check failed. No automatic database or schema rollback was attempted." >&2
  fi
  exit 1
fi

curl --fail --silent --show-error --max-time 10 http://127.0.0.1:3000/api/health >/dev/null
if [[ -n "$previous_tag" && "$previous_tag" != "$RELEASE_TAG" ]]; then printf '%s\n' "$previous_tag" > "$previous_file"; fi
printf '%s\n' "$RELEASE_TAG" > "$current_file"
chmod 0600 "$current_file" "$previous_file" 2>/dev/null || true
echo "Release deployed and application health returned HTTP 200. Demo, public indexing, Maps, and Web Push remain disabled."
