ARG POSTGRES_BASE_IMAGE=postgres:17.12-bookworm
FROM ${POSTGRES_BASE_IMAGE}
COPY --chmod=0755 deploy/linux/postgres/10-app-role.sh /docker-entrypoint-initdb.d/10-app-role.sh
