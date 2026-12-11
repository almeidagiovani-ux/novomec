#!/usr/bin/env bash
set -Eeuo pipefail

: "${APP_DB_USER:?APP_DB_USER is required for first database initialization}"
: "${APP_DB_PASSWORD:?APP_DB_PASSWORD is required for first database initialization}"

psql --set=ON_ERROR_STOP=1 \
  --username "$POSTGRES_USER" \
  --dbname "$POSTGRES_DB" \
  --set=app_user="$APP_DB_USER" \
  --set=database_name="$POSTGRES_DB" \
  --file=/docker-entrypoint-initdb.d/10-app-role.sql
