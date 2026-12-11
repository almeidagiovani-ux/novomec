ARG NODE_BASE_IMAGE=node:24.20.0-bookworm-slim

FROM ${NODE_BASE_IMAGE} AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM dependencies AS builder
WORKDIR /app
COPY . .
RUN npm run build:release

FROM dependencies AS migrator
WORKDIR /app
COPY drizzle.config.ts package.json package-lock.json ./
COPY drizzle ./drizzle
COPY src/db/schema.ts ./src/db/schema.ts
CMD ["npm", "run", "db:migrate"]

FROM ${NODE_BASE_IMAGE} AS runtime
ENV NODE_ENV=production \
    HOSTNAME=0.0.0.0 \
    PORT=3000 \
    PHOTO_STORAGE_DIR=/var/lib/freelimeira/photos
WORKDIR /app
RUN groupadd --system --gid 10001 freelimeira \
    && useradd --system --uid 10001 --gid 10001 --home-dir /app --no-create-home freelimeira \
    && install -d -o 10001 -g 10001 -m 0750 /var/lib/freelimeira/photos
COPY --from=builder --chown=10001:10001 /app/.next-release/standalone ./
COPY --from=builder --chown=10001:10001 /app/.next-release/static ./.next/static
COPY --from=builder --chown=10001:10001 /app/public ./public
USER 10001:10001
EXPOSE 3000
CMD ["node", "server.js"]
