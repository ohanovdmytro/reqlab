# syntax=docker/dockerfile:1

# ── 1. Build the web app (web/ → web/dist) ──────────────────────────────────
FROM node:22-alpine AS web
WORKDIR /app
# The web app imports ../shared/types.ts.
COPY shared/ shared/
COPY web/package.json web/package-lock.json web/
RUN npm ci --prefix web
COPY web/ web/
RUN npm --prefix web run build

# ── 2. Runtime: server (TypeScript run directly by Node) + built web app ────
FROM node:22-alpine AS runtime
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=5050 \
    REQLAB_DATA_DIR=/data \
    NODE_OPTIONS=--disable-warning=ExperimentalWarning
WORKDIR /app

# The server has no runtime dependencies (Node built-ins only), so no npm install here.
COPY server/package.json server/package.json
COPY server/src/ server/src/
COPY shared/ shared/
COPY --from=web /app/web/dist/ web/dist/

RUN mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 5050

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:5050/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]

CMD ["node", "server/src/index.ts"]
