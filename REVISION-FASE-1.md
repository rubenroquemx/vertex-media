# Revisión de la Fase 1 contra la sección 15

30 de noviembre de 2026; actualizada el 1 de diciembre con las pruebas de punta a punta y de accesibilidad. Solo cuentan los criterios de la sección 15 que tocan a la Fase 1. Recolector, bandeja, IA, SEO, redes, rendimiento del portal y costos de IA son de fases posteriores.

**Leyenda:**
- ✅ Probado automáticamente y pasa.
- ⏳ Escrito, pero sin ejecutar de punta a punta.
- ⬜ Pendiente.

## Pruebas automáticas

**Corrieron y pasan: 158 de 158.**

- **Unitarias:** fechas en hora de CDMX, variables de entorno, slugs, cabeceras y CSP, cifrado, límites de solicitudes, CSRF, XSS, contraseñas, TOTP, sesiones, matriz completa de permisos, documento TipTap, checklist, URLs del cuerpo, imágenes, presencia, alertas e IA simulada.
- **De integración:** contra PostgreSQL real, en una base temporal de `prisma dev`. Cubren 8 flujos de acceso y 10 flujos de notas.

**De punta a punta (Playwright): 14 de 14 pasan.** Corrieron el 1 de diciembre contra una construcción de producción local, con PostgreSQL 16 y Redis (D39).

- `tests/e2e/flujo.spec.ts`: cabeceras de seguridad; un error de acceso no revela si el correo existe; el ADMIN entra con doble factor, crea, publica, corrige y retira una nota (410); programar una nota a una hora futura; crear y quitar etiquetas desde el editor; subir una foto al soltarla; el REDACTOR no ve Publicar, no crea etiquetas y recibe 404 en las pantallas de administración.
- `tests/e2e/accesibilidad.spec.ts`: axe-core (WCAG 2.2 AA) sin errores en portada, `/correcciones`, entrar y recuperar, en escritorio y en móvil; en la nota pública; y en las 11 pantallas del panel (escritorio, notas, editor, historial, vista previa, usuarios, cuenta, etiquetas, secciones, bitácora y estado). Además, entrar solo con teclado (Tab y Enter), foco visible y "Saltar al contenido".
- Lo que encontraron y se corrigió: el botón "Lista numerada" del editor mostraba "1. Lista", un texto que no forma parte de su nombre accesible (WCAG 2.5.3). Ahora dice "Numerada".

## Criterios de la sección 15 que aplican a la Fase 1

| Área | Criterio | Estado | Dónde |
| --- | --- | --- | --- |
| Publicación | No se puede publicar con el checklist en rojo | ✅ Lo bloquea el servidor, no solo el botón | `tests/integration/notas.test.ts` |
| Publicación | Un REDACTOR no ve el botón Publicar | ✅ Lo prueban el servidor, la matriz de permisos y la prueba de punta a punta en pantalla | `permisos.test.ts`, `notas.test.ts`, `flujo.spec.ts` |
| Publicación | Programar a una hora publica en ± 1 min | ✅ Lógica del worker. ⏳ El worker corriendo con BullMQ | `notas.test.ts` |
| Historial | Toda edición crea revisión | ✅ Cada guardado manual y cada cambio de estado. El autoguardado no crea revisión (SPEC 9) | `notas.test.ts` |
| Historial | Una corrección pública aparece en la nota y en `/correcciones` | ✅ Datos, servicio y página pública | `notas.test.ts`, `flujo.spec.ts` |
| SEO | Cambiar un slug crea 301 | ✅ El slug queda fijo al publicar; cambiar la sección crea un 301 (D6). ⏳ La respuesta 301 del proxy | `notas.test.ts` |
| Seguridad | Contraseñas con Argon2 | ✅ Argon2id | `auth.test.ts` |
| Seguridad | Bloqueo tras 5 intentos fallidos | ✅ | `tests/integration/auth.test.ts` |
| Seguridad | Cabeceras CSP, HSTS y X-Frame-Options | ✅ Unitarias y respuesta real | `seguridad.test.ts`, `flujo.spec.ts` |
| Seguridad | `/admin` fuera de los sitemaps y con `noindex` | ✅ `noindex` en cabecera y metadatos (los sitemaps llegan en la Fase 3) | `seguridad.test.ts`, `flujo.spec.ts` |
| Accesibilidad | Todo el panel usable con teclado | ✅ axe-core sin errores en todo el panel; entrar y navegar con teclado, foco visible y "Saltar al contenido" | `accesibilidad.spec.ts` |

## Seguridad de 13.1 ya construida

- **Contraseñas:** mínimo 12 caracteres, lista local de ~49 mil comunes, Argon2id.
- **Doble factor:** TOTP obligatorio para EDITOR y ADMIN, con 10 códigos de recuperación de un solo uso y el secreto cifrado con AES-256-GCM.
- **Sesiones:**
  - Cookie `__Host-` que cambia al entrar.
  - Cierre por inactividad a las 8 h y caducidad a los 7 días.
  - "Cerrar todas mis sesiones" y lista de sesiones activas.
  - Aviso por correo cuando entras desde un dispositivo nuevo.
- **Recuperación de contraseña:** enlace de 30 minutos y un solo uso; al usarlo se cierran todas las sesiones. Las cuentas solo se crean por invitación.
- **Permisos:** se revisan en el servidor en cada acción y página. Se revisa también el objeto. Hay una prueba de la matriz completa.
- **Validación:** Zod en toda entrada; Prisma con una sola consulta SQL parametrizada (la búsqueda).
- **XSS:** limpieza con lista blanca. El cuerpo se dibuja como React y se valida cada URL.
- **CSRF:** verificación de origen y token en los formularios del panel.
- **Cabeceras:** CSP con nonce, HSTS, nosniff, Referrer-Policy, Permissions-Policy y `frame-ancestors 'none'`.
- **Archivos:**
  - Formato reconocido por su contenido; máximo 10 MB; SVG prohibido.
  - Se recodifican con sharp: se borran EXIF y GPS.
  - Se guardan con nombre aleatorio.
- **Límites de solicitudes** con Redis en entrar, doble factor, recuperación, invitación y subida de imágenes.
- **Bitácora:** no se puede editar (la base de datos se lo niega a la app) y nunca guarda secretos.
- **Avisos a los ADMIN** por cambio de rol, nuevo ADMIN y más de 20 inicios de sesión fallidos en una hora.
- **Base de datos con dos usuarios:** la app no puede cambiar tablas.
- **Dependencias:** `npm audit` en 0.

## Lo que falta para cerrar la fase

Hecho:
- ~~Correr las pruebas de punta a punta~~ (13 de 13).
- ~~Revisar con axe-core y con el teclado~~ (sin errores tras una corrección).
- ~~Construir las imágenes y comprobar que `web` y `worker` arrancan~~: corren en Easypanel desde el 1 de diciembre y `https://media.vertexapp.org/api/salud` responde `ok`.

Falta:
1. **Rubén entra como ADMIN** con el enlace de invitación que imprimió la semilla en los registros del `worker` en Easypanel: pone su contraseña y activa el doble factor.
2. **Correo SMTP en producción.** Sin él no salen las alertas ni los correos de recuperación y de dispositivo nuevo.
3. **Quedan sin prueba de punta a punta** (sí tienen prueba de lógica): la respuesta 301 del proxy y que una nota programada salga en ± 1 min con el worker y BullMQ corriendo. Se pueden comprobar a mano en producción programando una nota de prueba.
4. **Aprobación de Rubén:** "Fase 1 cerrada".
