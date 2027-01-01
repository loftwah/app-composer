FROM node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202
WORKDIR /app
ENV ASTRO_TELEMETRY_DISABLED=1 HOST=0.0.0.0 PORT=4321
COPY package*.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY astro.config.mjs .
COPY src src
RUN npm run build && chown -R node:node /app/dist
USER node
CMD ["node","dist/server/entry.mjs"]
