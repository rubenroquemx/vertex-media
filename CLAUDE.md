# Portal de noticias Vertex · media.vertexapp.org

Portal de noticias políticas (Nacional y Tabasco) con panel editorial propio, recolector de fuentes y redacción asistida por IA. Dueño: Rubén Roque (Vertex).

## Fuente de verdad
- `SPEC.md` es el documento maestro. Toda decisión de producto, datos, SEO, seguridad y legal está ahí. Léelo completo antes de la primera tarea de cada fase.
- Si algo no está en `SPEC.md`, o dos partes se contradicen: elige la opción más simple y segura, anótala en `DECISIONES.md` (fecha, sección, qué decidiste y por qué) y avisa a Rubén al final de la tarea. No inventes funciones que el documento no pide.
- Trabaja por fases (sección 16 de `SPEC.md`). No empieces una fase nueva hasta que la anterior pase sus criterios de aceptación (sección 15) y Rubén la apruebe.

## Reglas fijas
- Stack: Node 24, TypeScript estricto, Next.js (App Router), PostgreSQL 16 + Prisma, Redis + BullMQ, TipTap, Zod, Vitest + Playwright, Docker Compose (web, worker, db, redis).
- Interfaz del panel y del portal en español de México. Código, nombres de variables y commits pueden ir en inglés; los textos visibles, no.
- Zona horaria: `America/Mexico_City` en todo (`TZ` y `APP_TIMEZONE`). La base de datos guarda en UTC (`timestamptz`).
- Secretos solo en variables de entorno (`.env`, nunca en el repositorio). Mantén `.env.example` al día.
- Seguridad de la aplicación (sección 13.1) desde la fase 1: Argon2id, TOTP obligatorio para EDITOR y ADMIN, CSP con nonce, validación con Zod en toda entrada, permisos revisados en el servidor. El servidor y su sistema operativo los configura Rubén; no los toques.
- IA: solo la API de Anthropic, con `AI_MODEL_WRITER` y `AI_MODEL_LIGHT` desde el entorno. Si no hay `ANTHROPIC_API_KEY`, usa respuestas simuladas y muestra "IA no configurada"; nunca falles.
- El portal y la app de `vertexapp.org` no comparten cookies, sesiones, base de datos ni scripts (13.1, aislamiento).
- Cada cambio con pruebas. No marques una tarea como hecha si las pruebas fallan.

## Comandos
Requisitos: Node 24, Docker Desktop. Copia `.env.example` a `.env` y llena las claves (`openssl rand -hex 32` para `SESSION_SECRET` y `ENCRYPTION_KEY`).

| Para | Comando |
| --- | --- |
| Instalar dependencias | `npm install` (genera el cliente de Prisma) |
| Levantar base, Redis y Mailpit | `docker compose --profile dev up -d db redis mailpit` |
| Migrar la base | `npm run db:deploy` (aplica migraciones) · `npm run db:migrate` (crear una nueva en desarrollo) |
| Sembrar datos (municipios, secciones, páginas, ADMIN) | `npm run db:seed` → imprime el enlace de invitación del ADMIN (`ADMIN_EMAIL`) |
| Panel y portal en desarrollo | `npm run dev` → http://localhost:3000/admin |
| Worker en desarrollo | `npm run worker:dev` |
| Correos de desarrollo | http://localhost:8025 (Mailpit) |
| Pruebas unitarias e integración | `npm test` (las de integración necesitan `TEST_DATABASE_URL` apuntando a una base de pruebas migrada; sin ella se omiten) |
| Pruebas de punta a punta y accesibilidad (axe) | con la app corriendo: `E2E_DATABASE_URL=<base de pruebas> npm run test:e2e` · la primera vez: `npx playwright install chromium` · si se repiten seguidas, vacía el Redis de pruebas (límite de intentos de acceso, D35) · usa PostgreSQL 16 real, no `prisma dev` (D39) |
| Tipos y estilo | `npm run typecheck` · `npm run lint` |
| Construir para producción | `npm run build` · todo en contenedores: `docker compose up -d --build` |
| Migrar y sembrar en contenedores | `docker compose run --rm worker npm run db:deploy` · `docker compose run --rm worker npm run db:seed` |

Nunca apuntes `TEST_DATABASE_URL` ni `E2E_DATABASE_URL` a producción: las pruebas vacían tablas.
