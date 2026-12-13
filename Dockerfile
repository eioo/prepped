# syntax=docker/dockerfile:1.7

FROM oven/bun:1.4.3 AS deps

WORKDIR /app

COPY package.json bun.lock bunfig.toml ./
RUN --mount=type=cache,target=/root/.bun/install/cache \
    bun install --frozen-lockfile

FROM deps AS build

# Build-time config (Vite bakes import.meta.env at build)
ARG AUTH_MODE=password
ARG PUBLIC_UI_LOCALE=en
ARG INVITE_CODE=
ARG MEASUREMENT_SYSTEM=metric
ARG PUBLIC_DATE_LOCALE=

ENV AUTH_MODE=$AUTH_MODE
ENV PUBLIC_UI_LOCALE=$PUBLIC_UI_LOCALE
ENV INVITE_CODE=$INVITE_CODE
ENV MEASUREMENT_SYSTEM=$MEASUREMENT_SYSTEM
ENV PUBLIC_DATE_LOCALE=$PUBLIC_DATE_LOCALE

COPY . .
RUN bun run build

FROM oven/bun:1.4.3 AS prod-deps

WORKDIR /app

COPY package.json bun.lock bunfig.toml ./
RUN --mount=type=cache,target=/root/.bun/install/cache \
    bun install --frozen-lockfile --production

FROM oven/bun:1.4.3-slim AS runtime

WORKDIR /app

COPY --link --from=prod-deps /app/node_modules ./node_modules
COPY --link package.json ./
COPY --link docker-entrypoint.sh ./
COPY --link scripts/migrate-runtime.mjs scripts/migration-support.mjs ./scripts/
COPY --link drizzle ./drizzle
RUN chmod +x docker-entrypoint.sh && mkdir -p /app/data
COPY --link --from=build /app/dist ./dist

VOLUME /app/data

ENV HOST=0.0.0.0
ENV PORT=4321
ENV NODE_ENV=production

EXPOSE 4321

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["bun", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||4321)+'/ready').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"]

CMD ["./docker-entrypoint.sh"]
