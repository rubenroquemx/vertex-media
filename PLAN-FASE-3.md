# Plan de la Fase 3 · SEO y lanzamiento

2 de diciembre de 2026 · Propuesta para aprobación. No se ha escrito código de esta fase.

**Qué entrega la Fase 3 (SPEC 16.3):**
- Datos estructurados (12.3).
- Sitemaps, `robots.txt` y RSS (12.3, 14.4).
- IndexNow (14.4).
- Redirecciones (12.3, 13.1).
- Metas de rendimiento y accesibilidad (12.4, 15).
- Analítica con panel (12.5).
- Al cerrar: la lista de 14.4 y la salida a producción.

Además, lo que el SPEC asigna a esta fase en otras secciones:
- **Panel SEO del editor (12.2):** campos editables, semáforo y vistas previas. D8 dejó el punto "SEO completo" del checklist como "pendiente (fase 3)"; aquí empieza a bloquear. La propuesta automática con IA (`ai:seo`) es de la Fase 5.
- **Search Console (12.1, 12.5).**
- **Derecho de réplica (13):** formulario `/replica`, bandeja y plazos.
- **Monitoreo y alertas (13.2):** el resto de la tabla, Telegram, registro de errores y entorno de pruebas.
- **Panel de conversiones hacia la app (10.7).**
- **Seguridad antes de producción (13.1):** integración continua con `npm audit` y escaneo de secretos, `SECURITY.md` y `/.well-known/security.txt`.

**Qué no entra:** recolector y bandeja (Fase 4), nada con IA (Fase 5) y las funciones de 10.3 (Fase 6).

---

## 1. Decisiones que necesito antes de construir

Cada una lleva mi propuesta. Si estás de acuerdo con todas, basta con "aprobado".

### 1.1 Analítica (12.5): contador propio en lugar de Plausible o Umami

El SPEC pide Plausible o Umami autoalojado. Ya tenemos un contador propio sin cookies en Redis (PLAN-FASE-2, 1.4).

**Propuesta:**
- Ampliar ese contador en lugar de montar un servicio más en el servidor.
- **Qué se agrega:**
  - profundidad de lectura (25, 50, 75 y 100%)
  - altas al boletín
  - Escuchar y Compartir
  - clics a la app (UTM, 10.7)
- **Totales:** se guardan por día en PostgreSQL para tener historia. Redis solo guarda las últimas horas.
- **Recirculación y lectores que regresan:** se calculan con una marca en el navegador (`localStorage`), sin cookies y sin identificar a nadie. La página `/cookies` lo menciona.
- **Panel Analítica:**
  - notas más leídas
  - recirculación
  - lectores que regresan
  - interacciones por punto y por nota
  - clics hacia la app por nota, sección y aviso (el panel de conversiones de 10.7)

**Por qué:** no suma otro contenedor ni otro servicio que mantener. Además, los datos quedan junto a las notas.

**Si prefieres Umami:** lo montas tú en Easypanel y yo solo pongo su script, con la CSP ajustada.

### 1.2 Search Console (12.1 paso 3, 12.5)

**Propuesta:**
- Conexión de solo lectura con una "cuenta de servicio" de Google.
- **Lo haces tú, una sola vez:**
  1. Creas la cuenta de servicio en Google Cloud.
  2. La agregas como usuario en Search Console.
  3. Pones su clave en la variable `GSC_CREDENCIALES` de Easypanel.
- **Lo que hace el portal:**
  - El worker baja cada día las búsquedas y clics de cada página.
  - El panel muestra las consultas que traen tráfico a cada nota y al sitio.
- **Sin dependencias nuevas:** la firma se hace con `node:crypto`.
- **Sin la variable**, el panel dice "Search Console no conectado" y todo lo demás funciona igual.
- **Fase 5:** `ai:seo` usará esos términos.

### 1.3 Panel SEO del editor (12.2)

**Campos nuevos en `Article`, todos opcionales:**
- título SEO
- meta descripción
- palabra clave principal y secundarias
- título y descripción para redes

Si un campo queda vacío, se usa el titular o la bajada.

**Semáforo por regla:**

| Regla | Rojo (bloquea Publicar) | Amarillo (solo avisa) |
| --- | --- | --- |
| Título SEO | más de 65 caracteres | palabra clave fuera de los primeros 60 |
| Meta descripción | vacía | fuera de 140 a 160 caracteres, o sin la palabra clave |
| Palabra clave principal | vacía | ausente del primer párrafo |
| H2 | — | ningún H2 con una palabra clave secundaria |
| Imagen | (ya la exige el checklist: 1200 px, alt y crédito) | alt sin la palabra clave |
| Canibalización | — | otra nota publicada en los últimos 30 días con la misma palabra clave principal; sugiere enlazarla |
| Enlaces internos | — | menos de 2 enlaces a notas o temas |

**También lleva:**
- vista previa del resultado en Google
- vista previa de la tarjeta en WhatsApp y Facebook

**Notas ya publicadas:** quedan como están. Las reglas en rojo solo bloquean al publicar o al corregir.

### 1.4 Entorno de pruebas (13.2, 15)

La sección 15 dice que los criterios se cumplen "en el servidor de pruebas".

**Propuesta:**
- **Lo que hago yo en el código:** un modo `APP_ENTORNO=pruebas` que:
  - pide contraseña en todo el sitio (`PRUEBAS_CLAVE`)
  - pone `noindex` en todo
  - entrega un `robots.txt` que bloquea todo
  - no avisa a IndexNow
  - no manda el boletín
  - usa un tope de IA pequeño
- **Lo que haces tú:**
  - Creas en Easypanel una segunda copia del servicio, con su base y su Redis.
  - Le das el dominio `pruebas.media.vertexapp.org` (registro DNS).
  - Le pones esas dos variables.
- **Si no quieres un segundo servicio:** reviso los criterios en producción antes de dar de alta el sitio en Google, y lo anoto.

### 1.5 Réplica (13)

**Propuesta:**
- **Formulario `/replica`:**
  - Con campo trampa, tiempo mínimo de llenado y límite de solicitudes.
  - Enlazado en el pie, en Correcciones y al final de cada nota ("¿Te mencionamos? Solicita réplica").
- **Bandeja "Réplicas" en el panel:**
  - Estados Recibida, En revisión, Publicada y Rechazada con motivo.
  - Contador de plazo.
  - Aviso por correo un día antes del vencimiento y al vencer.
- **Plazo:** se configura en Ajustes, con un valor inicial de 3 días hábiles. El valor queda marcado como pendiente de que lo confirme el abogado.
- **Réplica publicada:**
  - Recuadro en la nota, antes de las fuentes, y página propia.
  - Registro en "Ver cambios".
  - El texto es el que mandó la persona, solo con correcciones de formato.
- **Tabla nueva `Replica`.** Cada paso queda en la bitácora.

### 1.6 Monitoreo (13.2)

**Lo que vigila el worker:**
- sitio y salud
- base de datos y Redis lentos
- colas (más de 50 trabajos esperando o uno atorado 15 min)
- notas programadas
- sitemap de noticias sin regenerarse en 1 h
- errores de IndexNow
- inicios de sesión fallidos
- certificado HTTPS a menos de 14 días de vencer

**Lo que queda fuera de la app:**
- **Recolector, IA y piloto automático:** sus alertas llegan con sus fases (4 y 5).
- **Respaldos:** son del servidor y los configuras tú. No los vigilo desde la app salvo que tu respaldo deje un archivo con la fecha; si lo hace, me dices dónde.
- **Monitor externo gratuito** (por ejemplo, UptimeRobot): lo das de alta tú contra `/api/salud`.

**Canales:**
- Correo, como hoy.
- Telegram si pones `TELEGRAM_BOT_TOKEN` y `TELEGRAM_CHAT_ID`.
- En Ajustes eliges el canal por tipo de alerta.

**Errores:**
- Tabla propia `ErrorLog` (ruta, mensaje y conteo, sin datos personales).
- Panel con los errores más frecuentes del día.
- Sentry queda opcional y fuera de esta fase.

### 1.7 RSS y sitemaps: direcciones

**RSS:**
- `/rss.xml` (todo)
- `/rss/nacional.xml` y `/rss/tabasco.xml`
- `/rss/[seccion].xml`

No uso `/[seccion]/feed.xml` porque choca con la dirección de las notas.

**Sitemaps:**
- `/sitemap.xml`: índice
- `/sitemap-news.xml`: últimas 48 h, sin Breves ni notas automáticas, máximo 1,000
- `/sitemaps/notas-AAAA-MM.xml`: uno por mes
- `/sitemaps/paginas.xml`: portada, coberturas, secciones, municipios, temas, autores y páginas
- `/sitemaps/imagenes.xml`: sin imágenes de terceros

### 1.8 `robots.txt` y Cloudflare

Hoy `https://media.vertexapp.org/robots.txt` lo entrega Cloudflare (su "robots.txt administrado", con las "content signals"), no el portal.

**Propuesta:** el portal genera el suyo:
- bloquea `/admin`, `/buscar`, `/api` y la vista previa
- enlaza los sitemaps

**Lo que haces tú:** revisar en Cloudflare que el robots.txt administrado esté apagado, o que al menos deje pasar el del portal. Si no, Google no verá los sitemaps desde ahí. En Search Console los mandas igual a mano.

---

## 2. Cambios en la base de datos

| Tabla | Cambio |
| --- | --- |
| `Article` | `seoTitulo`, `seoDescripcion`, `palabraClave`, `palabrasSecundarias` (lista), `socialTitulo`, `socialDescripcion`, `revisadaSeoEn` |
| `Replica` (nueva) | articleId, solicitante, cargo, contacto, texto, estado, motivo, recibidaEn, venceEn, publicadaEn |
| `MetricaDia` (nueva) | fecha, articleId?, tipo (vista, profundidad, punto, app), clave, conteo |
| `BusquedaGsc` (nueva) | fecha, página, consulta, clics, impresiones, posición |
| `ErrorLog` (nueva) | huella, ruta, mensaje, conteo, primeraVez, últimaVez |
| `Alerta` (nueva) | tipo, abiertaEn, resueltaEn. Hoy las alertas viven solo en Redis; la tabla da el historial de `/admin/estado` |

---

## 3. Pantallas

### 3.1 Panel

| Pantalla | Quién |
| --- | --- |
| Panel SEO dentro del editor de nota | Todos (publicar sigue siendo de EDITOR y ADMIN) |
| Analítica (sitio y por nota, Search Console, clics a la app) | EDITOR, ADMIN |
| Réplicas | EDITOR, ADMIN |
| Redirecciones (ver, crear y borrar las manuales) | ADMIN |
| Estado: componentes, alertas y errores del día | ADMIN |
| Ajustes: plazo de réplica, canales de alerta e IndexNow | ADMIN |

### 3.2 Portal

- **Nuevas:**
  - `/replica`
  - la página de cada réplica publicada
  - los RSS
  - los sitemaps
  - `robots.txt`
  - `/[clave-indexnow].txt`
  - `/.well-known/security.txt`
- **Datos estructurados (JSON-LD con nonce):**
  - `NewsArticle` con imagen en 16:9, 4:3 y 1:1, y editor `NewsMediaOrganization` con logo
  - `BreadcrumbList`
  - `WebSite` con búsqueda
  - `Person` en autores y fichas
  - `ClaimReview` en las verificaciones
- **Notas automáticas (9.2):** quedan preparadas para la Fase 5 con `noindex` y fuera de sitemaps e IndexNow.

---

## 4. Orden de trabajo

Cada paso termina con sus pruebas pasando y un commit. Despliego a producción al final de cada paso con el webhook, y te aviso.

1. **Integración continua:** GitHub Actions con:
   - typecheck, lint y pruebas unitarias y de integración contra PostgreSQL 16
   - pruebas de punta a punta con axe
   - `npm audit` (falla con vulnerabilidades altas)
   - escaneo de secretos

   Agrego también `SECURITY.md` y `security.txt`.
2. **Panel SEO:** campos, semáforo, vistas previas y el checklist que ya bloquea.
3. **Datos estructurados** en todas las páginas.
4. **Sitemaps, `robots.txt`, RSS e IndexNow.** IndexNow avisa al publicar, actualizar y retirar, sin Breves nuevas ni notas automáticas.
5. **Redirecciones:** pantalla del panel. Reviso el costo de D29 (una consulta por visita de nota): pasa a caché.
6. **Analítica:** eventos nuevos, totales diarios, panel y Search Console.
7. **Réplica.**
8. **Monitoreo y entorno de pruebas:** alertas que faltan, Telegram, errores y modo `APP_ENTORNO=pruebas`.
9. **Rendimiento:**
   - Lighthouse móvil en portada y nota, con meta de 90 o más en las cuatro categorías.
   - 150 KB de JavaScript o menos en la nota.
   - Core Web Vitals.

   Corrijo lo que falle.
10. **Cierre:**
    - revisión contra la sección 15
    - prueba de resultados enriquecidos de Google
    - depuradores de Facebook y WhatsApp
    - `REVISION-FASE-3.md` con la lista de 14.4 para ti

---

## 5. Cómo se prueba

- **Unitarias:**
  - cada regla del semáforo SEO
  - el armado de cada JSON-LD
  - el formato del sitemap de noticias (48 h, etiquetas obligatorias, sin Breves)
  - el RSS válido
  - los plazos de réplica en días hábiles
  - la firma para Search Console
- **Integración:**
  - IndexNow (con un servidor simulado) al publicar, actualizar y retirar
  - totales diarios de la analítica
  - réplica de punta a punta en la base
  - alertas que no se repiten en 30 minutos
- **De punta a punta:**
  - un editor llena el SEO y ve el bloqueo en rojo
  - un lector manda una réplica y el editor la publica
  - `robots.txt` y los sitemaps responden bien
  - axe en 0 en las páginas nuevas
- **Fuera de las pruebas automáticas** (los hago yo contra producción o pruebas y dejo el resultado en la revisión):
  - Lighthouse
  - prueba de resultados enriquecidos de Google
  - depurador de Facebook

**Criterios de la sección 15 que se cumplen en esta fase:**
- SEO
- Redes
- Rendimiento
- Accesibilidad en las páginas nuevas
- Seguridad (CSP, HSTS, X-Frame-Options, `/admin` fuera de sitemaps y con `noindex`)

---

## 6. Lo que necesito de ti

Nada de esto bloquea el arranque. Lo uso cuando llegue.

1. **Aprobación** de este plan o cambios a las decisiones de la sección 1.
2. **Cloudflare:** revisar el robots.txt administrado (1.8).
3. **Para el cierre** (lista de 14.4):
   - verificar el dominio en Search Console y Bing
   - crear la cuenta de servicio (1.2)
   - el monitor externo
   - Telegram, si lo quieres
4. **Opcional:** el segundo servicio de pruebas en Easypanel (1.4).
5. **Siguen pendientes de antes:**
   - nota de prueba de la Fase 2
   - logo SVG (lo usa el `NewsMediaOrganization`; mientras tanto va el ícono provisional)
   - datos de [FALTA] en las páginas legales
   - lista final de secciones

**Antes de pedir el alta en Google News (14.4)** hacen falta:
- de 30 a 50 notas propias en al menos dos semanas
- las páginas legales publicadas
- perfiles de autor completos

Eso es contenido, no código.
