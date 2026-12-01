# Plan de la Fase 1 · Base del portal Vertex

30 de noviembre de 2026 · Propuesta para aprobación. No se ha escrito código.

**Qué entrega la Fase 1 (SPEC 16.1):** proyecto Next.js + TypeScript, Docker Compose, PostgreSQL con el modelo de datos, tokens de diseño, inicio de sesión con roles y doble factor, notas con editor TipTap, flujo de estados e historial. También la seguridad de 13.1 y la página de salud de 13.2. La IA queda solo como interfaz con respuestas simuladas.

**Qué no entra:** portal público con diseño, recolector, bandeja, IA real, SEO, boletín, historias, publicidad, analítica, Caddy, respaldos y staging.

---

## 0. Estado de tu computadora

| Herramienta | Estado |
| --- | --- |
| Node 24 | ✅ v24.15.0 |
| Git | ✅ 2.49 (la carpeta aún no es repositorio) |
| Docker | ❌ **No está instalado.** Hace falta Docker Desktop (con WSL 2) para `docker compose up`. Puedo avanzar los primeros pasos sin él, pero no podré levantar la base de datos ni cerrar la fase. |

**Versiones que se fijarán** (consultadas hoy en npm): Next.js 16.4.6, Prisma 7.10.1, BullMQ 5.x, TipTap 3.x, Zod 4.x, SDK de Anthropic 0.x (último estable), PostgreSQL 16 y Redis 7. Prisma marca como "latest" una 8.0 en *release candidate*; uso la 7.10.1, que es la estable.

---

## 1. Estructura de carpetas

La raíz del repositorio es esta carpeta (`VERTEX MEDIA`). Como el nombre tiene espacio, Docker Compose usará el nombre fijo `portal-vertex`.

```
VERTEX MEDIA/
├─ SPEC.md · CLAUDE.md · ARRANQUE.md · DECISIONES.md · PLAN-FASE-1.md
├─ docker-compose.yml          # web, worker, db, redis (+ mailpit solo en desarrollo)
├─ Dockerfile                  # una imagen con dos destinos: web y worker
├─ .env.example                # todas las variables, sin valores secretos
├─ docker/db/init.sql          # crea el usuario de la app (sin permisos de cambiar tablas) y el de migraciones
├─ prisma/
│  ├─ schema.prisma
│  ├─ migrations/
│  └─ seed.ts                  # 17 municipios, secciones, páginas legales vacías, ajustes, ADMIN inicial
├─ src/
│  ├─ app/
│  │  ├─ (portal)/             # en la Fase 1 solo páginas mínimas sin diseño (ver duda 9)
│  │  ├─ admin/(acceso)/       # entrar, doble factor, recuperar, invitación
│  │  ├─ admin/(panel)/        # escritorio, notas, editor, usuarios, cuenta, auditoría, estado
│  │  └─ api/                  # /api/salud y /api/admin/*
│  ├─ server/                  # solo servidor
│  │  ├─ auth/                 # Argon2id, sesiones, TOTP, códigos de recuperación, bloqueo
│  │  ├─ permisos/             # matriz rol × acción + revisión del objeto
│  │  ├─ notas/                # servicio, estados, revisiones, checklist, slug
│  │  ├─ media/                # subida segura con sharp
│  │  ├─ seguridad/            # CSP con nonce, CSRF, límites con Redis, limpieza de HTML, cifrado AES-256-GCM
│  │  ├─ auditoria/            # AuditLog
│  │  ├─ correo/               # envío SMTP (Mailpit en desarrollo)
│  │  ├─ ia/                   # interfaz + proveedor simulado ("IA no configurada")
│  │  └─ db.ts · redis.ts · env.ts (variables validadas con Zod)
│  ├─ worker/                  # BullMQ: publicar programadas cada minuto, revisión de salud
│  ├─ components/              # UI del panel y editor TipTap con sus nodos propios
│  ├─ lib/                     # fechas en America/Mexico_City, utilidades compartidas
│  └─ styles/                  # tokens.css (sección 11) + fuentes autoalojadas
├─ tests/
│  ├─ unit/                    # Vitest
│  └─ e2e/                     # Playwright
└─ storage/                    # archivos subidos (fuera del repositorio)
```

## 2. Servicios de Docker Compose

| Servicio | Imagen | Qué hace |
| --- | --- | --- |
| `db` | postgres:16 | Base de datos, `TZ=America/Mexico_City`, volumen persistente |
| `redis` | redis:7 | Colas de BullMQ, límites de solicitudes, sesiones de bloqueo |
| `web` | la del repositorio (destino `web`) | Next.js: panel `/admin`, API y páginas públicas |
| `worker` | la del repositorio (destino `worker`) | Tareas en segundo plano |
| `mailpit` | axllent/mailpit | **Solo en desarrollo** (perfil `dev`): atrapa los correos para verlos en el navegador. Ver duda 7. |

Todos con `TZ` y `APP_TIMEZONE` en `America/Mexico_City` y revisiones de salud. En desarrollo, `web` corre con recarga en vivo.

## 3. Modelo de datos (Prisma)

Todas las tablas llevan `id` UUID, `createdAt`, `updatedAt` y `deletedAt` (borrado lógico). Fechas en `timestamptz`.

**Tablas de la sección 4:**

- `User`: nombre, slug (para `/autor/[slug]`), email, passwordHash, rol (`ADMIN`, `EDITOR`, `REDACTOR`), totpSecret cifrado, totpActivadoEn, activo, fotoId → Media, bio corta.
- `Source`, `FeedItem`, `Cluster`: se crean ya con sus campos, aunque se usan hasta la Fase 4.
- `Article`: todos los campos de la sección 4 (titular, slug, bajada, cuerpo JSON, quéPasó, porQuéImporta, quéSigue, cobertura, municipio, sección, tipo, estado, autor, editor, imagen, publicadaEn, actualizadaEn, tiempoLectura, origen, iaUsada). Además: `programadaPara`, `retiradaEn` y `motivoRetiro`.
- `ArticleRevision`, `ArticleSource`, `AiJob`, `Tag`, `Media`, `Subscriber`.
- Relaciones: `Article`–`Tag` muchos a muchos y `Cluster` 1–N `FeedItem`.
- Índices: `Article(slug)`, `Article(estado, publicadaEn)`, `FeedItem(hashUrl)`.
- Búsqueda de texto completo en español sobre titular + bajada + cuerpo plano, con columna generada `tsvector` e índice GIN (migración SQL revisada).

**Tablas de apoyo:** `Page`, `GlossaryTerm`, `Redirect`, `Poll`, `PollVote`, `ArticleFeedback`, `Setting`, y `Section` (ver duda 5).

**Tablas de seguridad (13.1):** `Session`, `TrustedDevice`, `AuditLog` (solo inserción), `RecoveryCode`, `PasswordResetToken`, `Invitation`.

**Las tablas de módulos posteriores se agregan en su fase, con su propia migración:** Fact, StyleGuide, AiFeedback, Story, StoryCard, Promise, PromiseUpdate, Question, McpToken, Replica, CoverageLean, AdSlot, AdCreative y VertexCta. Lo mismo vale para los campos de `Article` de 10.4, 10.5 y 12 (ver duda 3).

**Datos semilla:** los 17 municipios de Tabasco, las secciones iniciales, las páginas legales vacías, los ajustes por defecto (topes, nombre del medio) y el ADMIN inicial (ver duda 10).

## 4. Pantallas del panel en la Fase 1

| Ruta | Pantalla | Quién la ve |
| --- | --- | --- |
| `/admin/entrar` | Inicio de sesión (error genérico, bloqueo tras 5 intentos) | Todos |
| `/admin/entrar/verificar` | Código TOTP o código de recuperación | Todos |
| `/admin/recuperar` y `/admin/recuperar/[token]` | Recuperar contraseña (enlace de un uso, 30 min) | Todos |
| `/admin/invitacion/[token]` | Crear contraseña y activar doble factor (QR + 10 códigos) | Invitados |
| `/admin` | Escritorio: notas por estado, mis borradores, programadas de hoy | Todos |
| `/admin/notas` | Lista con filtros (estado, cobertura, sección, autor, búsqueda) | Todos (el REDACTOR edita solo las suyas) |
| `/admin/notas/nueva` y `/admin/notas/[id]` | Editor de dos columnas, checklist, autoguardado cada 10 s, aviso si otra persona tiene la nota abierta | Todos según permisos |
| `/admin/notas/[id]/historial` | Revisiones: comparar dos y restaurar | Todos según permisos |
| (diálogos del editor) | Enviar a revisión, publicar, programar, retirar (410), actualización o corrección pública | Publicar, programar y retirar: EDITOR y ADMIN |
| `/admin/etiquetas` | Etiquetas (tema, persona, institución, municipio) | EDITOR y ADMIN |
| `/admin/secciones` | Secciones del menú | ADMIN |
| `/admin/usuarios` | Invitar, cambiar rol, desactivar | ADMIN |
| `/admin/cuenta` | Firma (nombre, foto, bio), contraseña, doble factor, sesiones activas, "Cerrar todas mis sesiones" | Todos |
| `/admin/auditoria` | Bitácora de auditoría, solo lectura | ADMIN |
| `/admin/estado` | Semáforo de web, base de datos, Redis y worker | ADMIN |

**El editor TipTap en la Fase 1:**

- Subtítulos H2 y H3, negritas, enlaces, listas, cita destacada, imagen, video incrustado (YouTube, X, Facebook), caja de contexto, caja de verificación y documento adjunto.
- El JSON se valida con Zod y el HTML se limpia en el servidor con una lista blanca.

## 5. Orden de trabajo

Cada paso termina con sus pruebas pasando y un commit.

1. **Repositorio y esqueleto.** `git init`, `.gitignore` (con `.env` y `storage/`), Next.js con TypeScript estricto, ESLint, Vitest, Playwright, `tokens.css` con las fuentes autoalojadas, utilidades de fecha en hora de CDMX y `DECISIONES.md`.
2. **Docker.** `Dockerfile`, `docker-compose.yml`, `.env.example` y validación de variables con Zod. *(Aquí necesito Docker instalado.)*
3. **Base de datos.** `schema.prisma`, primera migración, los dos usuarios de la base de datos y la semilla.
4. **Seguridad base.**
   - Cabeceras: CSP con nonce, HSTS, X-Content-Type-Options, Referrer-Policy, Permissions-Policy y `frame-ancestors 'none'`.
   - Verificación de origen y token CSRF.
   - Límites de solicitudes con Redis.
   - Limpieza de HTML, cifrado AES-256-GCM y bitácora de auditoría.
5. **Acceso.**
   - Argon2id con mínimo 12 caracteres y lista local de contraseñas comunes.
   - Cookie `__Host-` con cambio de ID al entrar; 8 h por inactividad y 7 días en total.
   - TOTP obligatorio para EDITOR y ADMIN, con 10 códigos de recuperación.
   - Invitaciones, recuperación de contraseña y aviso por correo al entrar desde un dispositivo nuevo.
6. **Permisos.** Matriz rol × acción de la sección 9, revisión del objeto (el REDACTOR solo toca sus notas), negación por defecto y una prueba automática con la matriz completa.
7. **Notas.**
   - Servicio de notas y máquina de estados (Borrador → En revisión → Programada / Publicada → Retirada).
   - Slug, tiempo de lectura y una revisión en cada guardado manual y cada cambio de estado.
   - Comparar y restaurar revisiones, autoguardado y aviso de edición simultánea.
8. **Editor.** TipTap con los nodos propios y su conversión segura a HTML.
9. **Imágenes.** Subida de JPG, PNG, WebP y AVIF verificados por contenido, máximo 10 MB, recodificados con sharp (borra EXIF y GPS), con nombre aleatorio, alt y crédito obligatorios, y variantes WebP/AVIF.
10. **Publicación.**
    - Checklist que bloquea Publicar.
    - Publicar, programar (el worker revisa cada minuto) y retirar con 410.
    - Actualización contra corrección pública.
    - Páginas públicas mínimas de nota y de `/correcciones` para probar todo esto.
11. **Administración.** Usuarios, cuenta, etiquetas, secciones y auditoría.
12. **Salud.** `/api/salud`, `/admin/estado` y alertas básicas por correo (y por Telegram si hay token).
13. **IA simulada.** Interfaz `ia/` con proveedor simulado. Si no hay `ANTHROPIC_API_KEY`, todo responde "IA no configurada" sin fallar.
14. **Cierre.**
    - Pruebas de punta a punta: entrar con doble factor → crear nota → enviar a revisión → publicar → verla pública → corregir → verla en `/correcciones`.
    - Pruebas de seguridad: XSS en el editor, CSRF, matriz de permisos, archivos falsos y límite de solicitudes.
    - Comandos documentados en `CLAUDE.md` y revisión contra la sección 15.

---

## 6. Dudas y contradicciones del SPEC (con mi propuesta)

Contesta por número. Si estás de acuerdo con todo, basta con "aprobado".

1. **Docker no está instalado.** → Instala Docker Desktop para Windows (con WSL 2). Mientras tanto avanzo el paso 1.

2. **Línea de variables de entorno rota (sección 2).** El formato se rompió al exportar (`AI_MODEL``_WRITER, …`). → La interpreto como: `AI_MODEL_WRITER`, `AI_MODEL_LIGHT`, `AI_MONTHLY_BUDGET_USD`, `ENCRYPTION_KEY` y `SITE_URL`. Agrego `TZ`, `APP_TIMEZONE`, `DATABASE_URL_MIGRATE` (usuario de migraciones, 13.1), `ADMIN_EMAIL` y los opcionales `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` y `SENTRY_DSN`.

3. **"Modelo de Prisma completo de la sección 4" frente a los campos que aparecen después.** La sección 4 dice "once tablas", pero 10.4, 10.5, 12.2 y 12.6 agregan campos a `Article` y `Media`, y otras secciones agregan tablas. → En la Fase 1 creo todo lo de la sección 4, las tablas de apoyo y las de seguridad. Cada campo o tabla posterior se agrega en la fase que lo usa, con su propia migración. Así el modelo no carga campos que nadie llena todavía.

4. **"Por qué importa" (sección 4) y `porQueTeImporta` (10.4).** 10.4 dice que es el mismo campo con otro nombre visible. → Un solo campo, `porQueImporta`. En el portal se muestra como "Por qué te importa".

5. **Secciones y municipios.**
   - Los municipios: los 17 se siembran como etiquetas tipo `MUNICIPIO`, y `Article.municipio` apunta a una de ellas. Así `/tabasco/[municipio]` y la etiqueta son lo mismo.
   - Las secciones: tabla `Section` editable por el ADMIN, sembrada con Congresos, Elecciones 2027, Verificamos, Opinión y Datos mientras confirmas la lista final.
   - Choque de rutas: la ruta `/[seccion]` choca con `/nacional`, `/tabasco`, `/buscar`, `/tema`, etc. Esas palabras quedan reservadas y no pueden ser slug de sección.

6. **Cambiar la sección de una nota publicada cambia su URL** (`/[seccion]/[slug]`). → Se trata igual que un cambio de slug: redirección 301 automática.

7. **Correos en la Fase 1 sin SMTP.** El aviso de dispositivo nuevo, la recuperación de contraseña, las invitaciones y las alertas ya mandan correo, pero el SMTP llega en la Fase 3 y el SPEC fija cuatro servicios. → Mailpit como quinto servicio **solo en desarrollo**. En producción se usan las variables `SMTP_*`.

8. **El checklist exige "SEO completo" e "imagen de 1200 px con licencia u origen"**, pero el SEO llega en las fases 3 y 5 y la fototeca en la 2. →
   - En la Fase 1, el punto de SEO aparece como "pendiente (fase 3)" sin bloquear.
   - La imagen sí exige alt, crédito, origen y 1200 px desde ya.

9. **Para probar los criterios de la Fase 1 hace falta ver las notas publicadas**: programar, el 410 y la corrección en `/correcciones`. → Páginas públicas mínimas, sin diseño, que en la Fase 2 se reemplazan por las del lienzo v2.

10. **El ADMIN inicial.** No hay registro público y no debe haber contraseñas en el repositorio. → La semilla crea tu usuario con `ADMIN_EMAIL` e imprime en la consola un enlace de invitación de un solo uso. Ahí pones tu contraseña y activas el doble factor.

11. **Estilos.** El SPEC da a elegir entre CSS Modules y Tailwind. → CSS Modules con `tokens.css`: una dependencia menos y los colores salen solo de los tokens.

12. **Lista de contraseñas filtradas.** El SPEC pide una "lista local". → Una lista de unas 10,000 contraseñas comunes dentro del repositorio, sin consultar servicios externos.

13. **`AiJob.tipo`.** La lista de la sección 4 no incluye `BLOQUES` (10.5) ni los tipos de 10.4. → Creo el enum con los de la sección 4 y agrego los demás en la Fase 5.

14. **Lo que la Fase 2 toma del recolector (Fase 4).** La imagen de la nota de origen (12.6) y la barra "Cómo lo cuentan los medios" (10.4) dependen de los clusters. → En la Fase 2 solo va la versión manual; la automática entra con las fases 4 y 5.

15. **El nombre del medio.** Mientras decides entre "Vertex" y "Vertex Noticias", queda como un ajuste (`Setting`) que se cambia desde el panel, sin tocar código.

---

**Siguiente paso:** contesta las dudas o escribe "aprobado". Con eso hago el paso 1 y anoto cada decisión en `DECISIONES.md`.
