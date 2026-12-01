# syntax=docker/dockerfile:1
# Build a partir da raiz do monorepo (precisa de packages/contracts):
#   docker build -f backend/Dockerfile .
# better-sqlite3 tem binários prontos para glibc: por isso bookworm-slim, não alpine.
FROM node:22-bookworm-slim AS deps
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY packages/contracts/package.json packages/contracts/
COPY backend/package.json backend/
# CA extra opcional (rede com proxy TLS, ex.: Zscaler): ver docker-compose.ca-extra.yml
RUN --mount=type=secret,id=ca_extra,required=false \
    if [ -s /run/secrets/ca_extra ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca_extra; fi; \
    npm ci -w backend -w @shrink/contracts --omit=dev --no-audit --no-fund

FROM node:22-bookworm-slim
ENV NODE_ENV=production PORT=3000 DATABASE_PATH=/data/shrink.db BACKUP_DIR=/data/backups TRUST_PROXY=1
WORKDIR /app
COPY --from=deps /app/node_modules node_modules
COPY package.json tsconfig.base.json ./
COPY packages/contracts packages/contracts
COPY backend/package.json backend/tsconfig.json backend/
COPY backend/src backend/src
COPY backend/scripts backend/scripts
COPY backend/drizzle backend/drizzle
RUN mkdir -p /data && chown node:node /data
USER node
WORKDIR /app/backend
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s \
  CMD node -e "fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "--import", "tsx", "src/main.ts"]
