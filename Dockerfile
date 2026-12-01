# Una imagen con dos destinos: `web` (Next.js) y `worker` (BullMQ).
# docker compose los construye con `target:`.

FROM node:24-bookworm-slim AS base
ENV TZ=America/Mexico_City \
    APP_TIMEZONE=America/Mexico_City \
    NEXT_TELEMETRY_DISABLED=1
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
USER node
CMD ["npm", "run", "worker"]

# --- Web: salida standalone de Next.js ---
FROM base AS web
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
USER node
EXPOSE 3000
CMD ["node", "server.js"]
