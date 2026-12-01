# Revisión de la Fase 1 contra la sección 15

30 de noviembre de 2026. Solo cuentan los criterios de la sección 15 que tocan a la Fase 1. Recolector, bandeja, IA, SEO, redes, rendimiento del portal y costos de IA son de fases posteriores.

**Leyenda:**
- ✅ Probado automáticamente y pasa.
- ⏳ Escrito, pero sin ejecutar: falta Docker con Redis en esta computadora.
- ⬜ Pendiente.

## Pruebas automáticas

**Corrieron y pasan: 152 de 152.**

- **Unitarias:** fechas en hora de CDMX, variables de entorno, slugs, cabeceras y CSP, cifrado, límites de solicitudes, CSRF, XSS, contraseñas, TOTP, sesiones, matriz completa de permisos, documento TipTap, checklist, URLs del cuerpo, imágenes, presencia, alertas e IA simulada.
- **De integración:** contra PostgreSQL real, en una base temporal de `prisma dev`. Cubren 8 flujos de acceso y 10 flujos de notas.

**Escritas pero sin ejecutar:** las pruebas de punta a punta con Playwright (`tests/e2e/flujo.spec.ts`). Necesitan la app corriendo con Redis.

## Criterios de la sección 15 que aplican a la Fase 1

| Área | Criterio | Estado | Dónde |
| --- | --- | --- | --- |
| Publicación | No se puede publicar con el checklist en rojo | ✅ Lo bloquea el servidor, no solo el botón | `tests/integration/notas.test.ts` |
| Publicación | Un REDACTOR no ve el botón Publicar | ✅ Lo prueban el servidor y la matriz de permisos. ⏳ En pantalla, lo cubre la prueba de punta a punta | `permisos.test.ts`, `notas.test.ts`, `flujo.spec.ts` |
| Publicación | Programar a una hora publica en ± 1 min | ✅ Lógica del worker. ⏳ El worker corriendo con BullMQ | `notas.test.ts` |
| Historial | Toda edición crea revisión | ✅ Cada guardado manual y cada cambio de estado. El autoguardado no crea revisión (SPEC 9) | `notas.test.ts` |
| Historial | Una corrección pública aparece en la nota y en `/correcciones` | ✅ Datos y servicio. ⏳ Página pública | `notas.test.ts`, `flujo.spec.ts` |
| SEO | Cambiar un slug crea 301 | ✅ El slug queda fijo al publicar; cambiar la sección crea un 301 (D6). ⏳ La respuesta 301 del proxy | `notas.test.ts` |
| Seguridad | Contraseñas con Argon2 | ✅ Argon2id | `auth.test.ts` |
| Seguridad | Bloqueo tras 5 intentos fallidos | ✅ | `tests/integration/auth.test.ts` |
| Seguridad | Cabeceras CSP, HSTS y X-Frame-Options | ✅ Unitarias. ⏳ Respuesta real | `seguridad.test.ts`, `flujo.spec.ts` |
| Seguridad | `/admin` fuera de los sitemaps y con `noindex` | ✅ `noindex` en cabecera y metadatos (los sitemaps llegan en la Fase 3) | `seguridad.test.ts` |
| Accesibilidad | Todo el panel usable con teclado | ⬜ Hay etiquetas, foco visible, "Saltar al contenido" y botones de 44 px, pero falta revisarlo a mano y con axe-core en el navegador | — |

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

1. **Instalar Docker Desktop.** Después:
   - Levantar `db`, `redis` y `mailpit`.
   - Correr `db:deploy` y `db:seed`.
   - Entrar con el enlace de invitación.
2. **Correr `npm run test:e2e`** y corregir lo que falle. Es la primera vez que la interfaz corre completa en un navegador.
3. **Revisar con axe-core y a mano con el teclado.**
4. **Construir las imágenes** con `docker compose up -d --build` y comprobar que `web` y `worker` arrancan.
5. **Aprobación de Rubén:** "Fase 1 cerrada".
