# Decisiones

Registro de lo que `SPEC.md` no dice o donde dos partes se contradicen. Formato: fecha · sección · qué se decidió · por qué.

## Fase 1 (aprobadas por Rubén el 30 de noviembre de 2026 con el plan de `PLAN-FASE-1.md`)

| # | Fecha | Sección | Decisión | Por qué |
| --- | --- | --- | --- | --- |
| D1 | 2026-11-30 | 2 | Versiones fijas: Next.js 16.4.6, React 19.3.1, TypeScript 6.0.3, Prisma 7.10.1, Zod 4.6.7, Vitest 5.1.2, Playwright 1.65.1, `@types/node` 24. | Prisma marca como "latest" una 8.0 RC (no estable). TypeScript 7 es el compilador nuevo y Next.js aún no lo declara compatible. Los tipos de Node siguen la versión 24 del runtime. |
| D2 | 2026-11-30 | 2 | Variables de entorno: `DATABASE_URL`, `DATABASE_URL_MIGRATE`, `REDIS_URL`, `SESSION_SECRET`, `ENCRYPTION_KEY`, `ANTHROPIC_API_KEY`, `AI_MODEL_WRITER`, `AI_MODEL_LIGHT`, `AI_MONTHLY_BUDGET_USD`, `SITE_URL`, `STORAGE_PATH`, `SMTP_*`, `TZ`, `APP_TIMEZONE`, `ADMIN_EMAIL`. Opcionales: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `SENTRY_DSN`. | La línea de la sección 2 se rompió al exportar. Se agregan las que piden 13.1, 13.2 y el arranque del ADMIN. |
| D3 | 2026-11-30 | 4 | En la Fase 1 se crean las tablas de la sección 4, las de apoyo y las de seguridad. Los campos y tablas de secciones posteriores se agregan con su propia migración en la fase que los usa. | No cargar el modelo con campos que nadie llena todavía. |
| D4 | 2026-11-30 | 4, 10.4 | "Por qué importa" y "Por qué te importa" son un solo campo, `porQueImporta`. | 10.4 lo describe como el mismo campo con otro nombre visible. |
| D5 | 2026-11-30 | 4, 10 | Los 17 municipios se siembran como `Tag` tipo `MUNICIPIO`, y `Article.municipio` apunta a esa etiqueta. Las secciones viven en la tabla `Section`, editable por el ADMIN y sembrada con Congresos, Elecciones 2027, Verificamos, Opinión y Datos. Los slugs `nacional`, `tabasco`, `buscar`, `tema`, `autor`, `admin`, `api`, `correcciones`, `historias`, `pregunta`, `promesas`, `replica` y los de páginas fijas quedan reservados y no pueden ser sección. | Una sola fuente para municipio y etiqueta, y evitar que `/[seccion]` choque con otras rutas. |
| D6 | 2026-11-30 | 9, 12.2 | Cambiar la sección de una nota publicada cambia su URL y crea una redirección 301, igual que cambiar el slug. | La URL es `/[seccion]/[slug]`. |
| D7 | 2026-11-30 | 2, 13.1 | Mailpit como quinto servicio de Docker Compose, **solo en desarrollo** (perfil `dev`). En producción se usan las variables `SMTP_*`. | La Fase 1 ya manda correos (invitaciones, recuperación, dispositivo nuevo, alertas) y el SMTP real llega en la Fase 3. |
| D8 | 2026-11-30 | 9, 12 | En la Fase 1 el punto "SEO completo" del checklist se muestra como "pendiente (fase 3)" y no bloquea. La imagen sí exige desde ya alt, crédito, origen y 1200 px de ancho. | El SEO se construye en las fases 3 y 5. |
| D9 | 2026-11-30 | 15, 16 | Páginas públicas mínimas y sin diseño (nota y `/correcciones`) en la Fase 1. | Hacen falta para probar programar, el 410 y las correcciones públicas. Se reemplazan en la Fase 2. |
| D10 | 2026-11-30 | 13.1 | El ADMIN inicial se crea en la semilla con `ADMIN_EMAIL`, sin contraseña. La semilla imprime en la consola un enlace de invitación de un solo uso para poner contraseña y activar el doble factor. | No hay registro público ni contraseñas en el repositorio. |
| D11 | 2026-11-30 | 2, 11 | Estilos con CSS Modules y `tokens.css`, sin Tailwind. | Una dependencia menos; los colores salen solo de los tokens. |
| D12 | 2026-11-30 | 13.1 | Lista local de unas 10,000 contraseñas comunes en el repositorio, sin servicios externos. | La sección 13.1 pide una lista local. |
| D13 | 2026-11-30 | 4 | El enum `AiJob.tipo` lleva los valores de la sección 4. `BLOQUES` y los de 10.4 se agregan en la Fase 5. | Igual que D3. |
| D14 | 2026-11-30 | 10.4, 12.6 | En la Fase 2 la barra "Cómo lo cuentan los medios" y la imagen de la nota de origen van solo en versión manual. La automática llega con las fases 4 y 5. | Dependen del recolector (Fase 4). |
| D15 | 2026-11-30 | 16 | El nombre público del medio es un ajuste (`Setting`) editable desde el panel; por ahora "Vertex". | Rubén aún no decide entre "Vertex" y "Vertex Noticias". |
| D17 | 2026-11-30 | 2 | El worker corre en producción con `tsx` sobre el código TypeScript, en el destino `worker` del mismo `Dockerfile`. Ese destino también sirve para migrar y sembrar. | Evita un segundo paso de compilación solo para el worker. |
| D18 | 2026-11-30 | 13.1 | Se fuerza `effect@3.22.5` con `overrides` en `package.json`. | Prisma 7.10.1 trae `effect@3.20.0`, con una vulnerabilidad alta (ReDoS). Con el ajuste, `npm audit` queda en 0. Quitar el ajuste cuando Prisma lo actualice. |
| D19 | 2026-11-30 | 4, 12.6 | `Media` lleva desde la Fase 1 `origen`, `licencia` y `urlOrigen`. | D8 exige origen de la imagen para publicar. |
| D20 | 2026-11-30 | 4, 13.1 | `AuditLog` no lleva `updatedAt` ni `deletedAt`. La migración quita al usuario de la app los permisos de modificar y borrar en esa tabla. | Es una bitácora que no se puede editar. |
| D21 | 2026-11-30 | 13.1 | El usuario de migraciones (`vertex_migrate`) tiene permiso `CREATEDB`. El usuario de la app no. | `prisma migrate dev` necesita crear una base temporal para comparar. |
| D22 | 2026-11-30 | 4 | Búsqueda de texto completo con una configuración propia `es_sin_acentos` (español + `unaccent`). Es una columna generada `busqueda` con pesos: titular A, bajada B y cuerpo C. | Que "eleccion" encuentre "elección" y "presupuestos" encuentre "presupuesto". |
| D23 | 2026-11-30 | 9 | El REDACTOR edita sus propias notas solo en Borrador o En revisión. Una vez programada o publicada, solo la cambia un EDITOR o ADMIN. | Cambiar una nota pública equivale a publicar, y publicar es de EDITOR (tabla de roles de la sección 9). |
| D24 | 2026-11-30 | 9 | Las notas publicadas o programadas no se autoguardan: solo se guardan a mano, eligiendo "Actualización" o "Corrección". | Un autoguardado cambiaría el texto público sin que nadie decida qué tipo de cambio es. |
| D25 | 2026-11-30 | 9 | Si una nota programada ya no cumple el checklist cuando llega su hora, no se publica: vuelve a En revisión y queda en la bitácora. | Nada sale con el checklist en rojo. |
| D26 | 2026-11-30 | 13.1 | La lista local de contraseñas comunes es la de `@zxcvbn-ts/language-common` (unas 49,000), más palabras obvias del portal ("vertex", "tabasco", "contraseña"…). Sustituye a las 10,000 de D12. | Es una lista mantenida y más completa, sin consultar servicios externos. Dependencia nueva fuera de la sección 2. |
| D27 | 2026-11-30 | 15 | Pruebas de integración contra una base PostgreSQL real con `TEST_DATABASE_URL`. Sin esa variable se omiten. Cada prueba vacía las tablas; la ayuda se niega si la URL parece de producción. | Probar permisos, estados e historial con la base real, no con simulaciones. |
| D28 | 2026-11-30 | 13.1 | Por A1, el layout raíz usa `connection()` y todas las páginas se generan por solicitud. | Una página estática no recibe el nonce y la CSP bloquearía sus scripts. |
| D29 | 2026-11-30 | 9, 12.3 | El proxy resuelve las direcciones de nota (`/seccion/slug`): responde 301 si hay redirección y 410 si la nota se retiró. Hace una consulta a la base por visita de nota. | Next.js no tiene forma de responder 410 desde una página. En la Fase 3, con caché, se revisa el costo. |
| D30 | 2026-11-30 | 13.1 | Una página del panel sin permiso responde 404, no 403. | `forbidden()` de Next.js sigue siendo experimental; 404 además no revela que la página existe. |
| D31 | 2026-11-30 | 13.1 | Quedan para después: regenerar los códigos de recuperación desde "Mi cuenta" y que un REDACTOR active el doble factor por su cuenta (hoy solo lo activa si su rol lo exige). Si un ADMIN cambia a alguien a EDITOR o ADMIN sin doble factor, se cierran sus sesiones y al entrar lo configura. | No lo pide el SPEC de forma explícita; no bloquea la fase. |
| D32 | 2026-11-30 | 13.2 | El worker revisa `/api/salud` cada minuto. Si una nota programada lleva más de 2 minutos sin salir, avisa. Las alertas no se repiten en 30 minutos y avisan al resolverse. | Criterios de 13.2 que aplican a la Fase 1. |
| D33 | 2026-12-01 | 2, 13.1, 14.4 | **Decisión de Rubén:** el portal vive en `https://media.vertexapp.org`, no en `noticias.vertexapp.org`. Todas las URLs salen de `SITE_URL`; el boletín sigue en `boletin.vertexapp.org`. | Es el dominio ya desplegado en Easypanel. Falta actualizarlo en el documento maestro (SPEC 2, 13.1, 14.4) y en el lienzo de arquitectura. |
| D16 | 2026-11-30 | 2 | Fuentes Inter y Source Serif 4 autoalojadas desde los paquetes `@fontsource-variable` (no `next/font/google`). | `next/font/google` descarga de Google al construir; así la construcción no depende de la red. |

## Avisos para Rubén

| # | Fecha | Sección | Asunto | Propuesta |
| --- | --- | --- | --- | --- |
| A1 | 2026-11-30 | 12.4, 13.1 | **CSP con nonce contra páginas cacheadas (ISR).** Según la documentación de Next.js 16, una CSP con nonce obliga a generar cada página en cada visita: desactiva ISR y el caché. La sección 13.1 pide nonce y la 12.4 pide ISR. | Fase 1: nonce en todo (aún no hay portal con tráfico). En la Fase 2, para el portal público, usar la alternativa de Next.js con hashes de integridad (SRI) y mantener el nonce en `/admin`. Se decide al iniciar la Fase 2. |
