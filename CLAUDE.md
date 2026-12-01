# Portal de noticias Vertex · noticias.vertexapp.org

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
Define y documenta aquí, al terminar la fase 1, los comandos para: levantar en desarrollo, correr pruebas, migrar la base, sembrar datos de ejemplo y construir para producción.
