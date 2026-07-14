#!/bin/sh
set -eu

DATA_DIR="${NOVOMEC_DATA_DIR:-/data}"
DATABASE_FILE="${DATA_DIR}/novomec.db"

mkdir -p "${DATA_DIR}"
if [ ! -f "${DATABASE_FILE}" ]; then
  cp /app/prisma/novomec.seed.db "${DATABASE_FILE}"
fi

export DATABASE_URL="${DATABASE_URL:-file:${DATABASE_FILE}}"
./node_modules/.bin/prisma migrate deploy

exec ./node_modules/.bin/next start -H 0.0.0.0 -p "${PORT:-3000}"
