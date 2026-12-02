# Una imagen con dos destinos: `web` (Next.js) y `worker` (BullMQ).
# docker compose los construye con `target:`.

FROM node:24-bookworm-slim AS base
ENV TZ=America/Mexico_City \
    APP_TIMEZONE=America/Mexico_City \
    NEXT_TELEMETRY_DISABLED=1
# OpenSSL: lo necesita el motor de migraciones de Prisma (prisma migrate deploy).
# fonts-dejavu-core: letra para la tarjeta tipográfica que se dibuja con sharp (12.6).
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates fonts-dejavu-core \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app

# --- Dependencias completas ---
FROM base AS deps
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
# postinstall genera el cliente de Prisma, por eso el esquema se copia antes.
RUN npm ci

# --- Compilación ---
FROM deps AS build
COPY . .
RUN npx prisma generate && npm run build

# --- Worker: código fuente + dependencias completas (lo ejecuta tsx) ---
# También sirve para migrar y sembrar: docker compose run --rm worker npm run db:deploy
FROM base AS worker
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json /app/tsconfig.json /app/prisma.config.ts ./
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/src ./src
# Carpeta de archivos subidos con dueño node (el volumen hereda el permiso).
RUN mkdir -p /app/storage && chown node:node /app/storage
USER node
# Al arrancar: aplica migraciones pendientes y la semilla (no duplica; mientras el ADMIN no tenga
# contraseña, imprime su enlace de invitación en los registros). Luego inicia el worker.
CMD ["sh", "-c", "npx prisma migrate deploy && npx tsx prisma/seed.ts && npm run worker"]

# --- Web: salida standalone de Next.js ---
FROM base AS web
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
RUN mkdir -p /app/storage && chown node:node /app/storage
USER node
EXPOSE 3000
CMD ["node", "server.js"]
