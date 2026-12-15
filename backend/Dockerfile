FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

FROM ghcr.io/gis-ops/docker-valhalla/valhalla@sha256:060da5b92e6024a67f65135c236d918b021d63e73d1808a0d55b7e7cbd17240c AS koyeb
ARG REMOTE_TILES=0
ENV SCOOTROUTE_REMOTE_TILES=${REMOTE_TILES}
ENV NODE_ENV=production PORT=3000 VALHALLA_URL=http://127.0.0.1:8002 SCOOTROUTE_WEB_ROOT=/web
WORKDIR /app
COPY --from=build /usr/local/bin/node /usr/local/bin/node
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/package.json ./
COPY --from=web_dist / /web/
COPY --from=valhalla_data --chown=59999:59999 /valhalla.json /custom_files/valhalla.json
COPY --from=valhalla_data /admin_data/admins.sqlite /custom_files/admin_data/admins.sqlite
COPY --from=valhalla_data /timezone_data/timezones.sqlite /custom_files/timezone_data/timezones.sqlite
COPY --from=valhalla_data /elevation_data/ /custom_files/elevation_data/
USER root
RUN --mount=type=bind,from=valhalla_data,target=/tmp/valhalla_data \
    if [ "$REMOTE_TILES" != 1 ]; then cp /tmp/valhalla_data/valhalla_tiles.tar /custom_files/valhalla_tiles.tar; fi
RUN node --input-type=commonjs -e ' \
  const fs = require("node:fs"); \
  const path = "/custom_files/valhalla.json"; \
  const config = JSON.parse(fs.readFileSync(path, "utf8")); \
  config.httpd.service.listen = "tcp://127.0.0.1:8002"; \
  config.mjolnir.max_cache_size = 32 * 1024 * 1024; \
  config.mjolnir.use_lru_mem_cache = true; \
  config.mjolnir.lru_mem_cache_hard_control = true; \
  fs.writeFileSync(path, JSON.stringify(config));'
COPY start-combined.sh configure-remote-tiles.cjs ./
USER valhalla
EXPOSE 3000
ENTRYPOINT ["/bin/bash", "/app/start-combined.sh"]
CMD []

FROM node:24-bookworm-slim AS production
ENV NODE_ENV=production
ENV PORT=3000
WORKDIR /app
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/package.json ./
USER node
EXPOSE 3000
CMD ["node", "dist/index.js"]
