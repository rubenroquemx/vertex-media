# Plan de la Fase 2 · Portal público

1 de diciembre de 2026 · Propuesta para aprobación. No se ha escrito código de esta fase.

**Qué entrega la Fase 2 (SPEC 16.2):**
- Portal público con el diseño del lienzo v2: portada, coberturas, municipios, secciones, nota, temas, autores y búsqueda.
- Páginas institucionales y legales (14.1).
- Etiquetas para redes (14.3).
- Puntos de interacción (10.1).
- Historias del día (10.2).
- Fototeca y flujo de imágenes destacadas (12.6, sin IA).
- Boletín con doble confirmación.

Además, lo que el SPEC asigna a esta fase en otras secciones:
- La lectura de Vertex en versión manual (10.4).
- Bloques infográficos con edición manual (10.5).
- Espacios de publicidad y su panel (10.6).
- Avisos "Datos en Vertex" con UTM (10.7).

**Qué no entra:** datos estructurados, sitemaps, RSS, IndexNow, metas de Lighthouse, analítica con panel, réplica y staging (todo Fase 3). Tampoco recolector ni bandeja (Fase 4), ni nada con IA (Fase 5).

**Lo que necesito de ti para esta fase** (ARRANQUE.md): nombre público del portal, logo monocromático en SVG y la lista final de secciones del menú. Ninguno bloquea el arranque:
- El nombre ya es un ajuste editable (D15).
- Mientras no llegue el logo, uso el nombre en texto.
- Las secciones se editan en el panel.

---

## 1. Decisiones que necesito antes de construir

Cada una lleva mi propuesta. Si estás de acuerdo con todas, basta con "aprobado".

### 1.1 Caché del portal y la CSP (aviso A1)

**El problema:**
- 13.1 pide CSP con nonce.
- 12.4 pide páginas cacheadas (ISR).
- En Next.js no se pueden tener las dos cosas: hoy todo el sitio se genera en cada visita (D28).

**Propuesta:**
- **Portal público:** páginas cacheadas con revalidación al publicar. Su CSP no usa nonce: usa `script-src 'self'` más los hashes de integridad (SRI) que genera Next.js.
- **`/admin` y `/api`:** se quedan con nonce, como ahora.

**Condición:**
- Compruebo al empezar que el SRI de Next.js 16.4 funciona con nuestra construcción.
- Si no funciona, el portal usa `'self'` más los hashes calculados al construir, y lo anoto.
- En ningún caso uso `'unsafe-inline'` para scripts.

**Lo que no cambia:** la regla del 301 y el 410 por proxy (D29) se mantiene. Revisaré su costo en la Fase 3, como dice D29.

### 1.2 Lo que el diseño muestra y el SPEC deja fuera de la v1

El lienzo v2 tiene módulos que el SPEC (1 y 10) manda a fases posteriores. **Propuesta: manda el SPEC.**

| En el lienzo | Qué hago en la Fase 2 |
| --- | --- |
| "Iniciar sesión" y "Activar alertas" en la cabecera | No van: no hay cuentas de lector en la v1. "Seguir tema" se apunta al boletín (10.1). |
| Monitor legislativo (portada) y "Estado de la iniciativa" (nota) | No van (SPEC 1: fuera de la v1). El bloque infográfico "Proceso" (10.5) cubre las etapas de una iniciativa dentro de la nota. |
| Mapa de Tabasco clicable | Un mapa SVG simple de los 17 municipios, donde cada municipio es un enlace a su página, más la lista en texto. Sin datos encima. El mapa interactivo con datos queda para después. |
| Modo oscuro en "Ajustes de lectura" | No va. Los tokens quedan preparados (SPEC 11). Los ajustes de lectura llevan tamaño de letra y modo limpio. |
| Clima en la cabecera | No va: depende de un servicio externo. |
| "Rumbo a 2027" con cuenta regresiva | Va como módulo fijo: días que faltan para el 6 de junio de 2027, más un enlace a la sección Elecciones 2027. |
| "Agenda de la semana" | No va: el SPEC no la define ni tiene tabla. Se puede agregar después. |
| "Quién es quién" y la ficha con iniciativas y asistencia | Va la ficha con nombre, cargo, foto, descripción y notas, a partir de las etiquetas tipo PERSONA. No llevan cifras legislativas, porque son datos del monitor. El directorio es la lista de esas etiquetas. |
| "Unirme por WhatsApp" | Un enlace al canal de WhatsApp si llenas su URL en Ajustes; si está vacío, no se muestra. |
| "Escuchar resumen" de Lo esencial | Usa la voz del navegador, igual que "Escuchar" en la nota. |
| "Descargar datos (CSV)" en la votación | No va. |

### 1.3 Boletín "La síntesis de las 7:00"

La Fase 2 incluye alta, doble confirmación y baja en un clic.

**Propuesta: también el envío diario a las 7:00 de lunes a viernes.** El correo es automático:
- toma las notas publicadas en las últimas 24 h, filtradas por la cobertura elegida
- si no hay notas, no se envía
- se manda con Resend desde `boletin.vertexapp.org`, que ya funciona

Sin el envío, la gente se suscribe y no recibe nada.

### 1.4 Medición de los puntos de interacción

La analítica con panel (12.5) es de la Fase 3. Pero "Lo más leído" necesita contar visitas desde ya.

**Propuesta:**
- Un contador propio en Redis, sin cookies ni datos personales (SPEC 10). Cuenta las visitas de las últimas 24 h y los clics de cada punto de interacción.
- El portal lo alimenta con `navigator.sendBeacon` hacia `/api/evento`, con límite de solicitudes.
- En la Fase 3 se conecta a la analítica y al panel.

### 1.5 Imágenes

**Fototeca:**
- Carga masiva, búsqueda por etiqueta y fecha, y marca de "ya usada".
- Punto focal, con recortes 16:9, 4:3, 1:1 y 9:16 hechos con sharp.
- Lectura de los datos IPTC de la cámara antes de limpiar los metadatos. Para leer IPTC propongo la dependencia `exifr`, que va fuera de la sección 2 y lo anoto. La ubicación GPS no se guarda.

**Cambiar imagen**, en el orden de 12.6:
1. Fototeca.
2. Foto oficial con licencia.
3. Búsqueda en Wikimedia Commons, solo con licencias libres y con autor y licencia copiados.
4. Agencia.
5. Tarjeta tipográfica automática.

**Queda para después:**
- La imagen de la nota de origen llega con el recolector en la Fase 4 (D14).
- Las sugerencias con visión llegan en la Fase 5.

**Exportar como imagen 1080×1350** (Lectura de Vertex y bloques): propongo dejarlo para la Fase 3, junto con redes. No afecta al lector.

### 1.6 Páginas legales

Se crean todas las de 14.1, más `/como-medimos` (10.4), editables desde el panel. Llevan un texto inicial que marca lo pendiente con `[FALTA: …]`, por ejemplo:
- el responsable legal y su domicilio
- el correo de la redacción

Mientras tenga un `[FALTA]`, la página no se puede publicar (igual que el checklist de notas).

El enlace "¿Te mencionamos? Solicita réplica" llega con `/replica` en la Fase 3.

---

## 2. Cambios en la base de datos

Una migración por bloque de trabajo (D3).

| Tabla | Cambios |
| --- | --- |
| `Article` | `impactoTabasco`, `impactoNacional` (1–5), `gruposAfectados` (lista), `queFaltaSaber`, `bloques` (JSON validado con Zod), `palabrasPropias`, `esBreve`, `incluirEnHistorias`, `tituloCorto` (≤ 90) |
| `ArticleRevision` | El snapshot incluye los campos nuevos (bloques y Lectura de Vertex) |
| `CoverageLean` | Nueva: articleId, articleSourceId, enfoque (`FAVORABLE`, `NEUTRAL`, `CRITICO`), justificación, revisadoPor. En esta fase la llena el editor a mano |
| `Media` | `autor`, `puntoFocal`, `recortes` (JSON), relación con `Tag`, datos IPTC. Se agregan al enum de origen `COMMONS`, `AGENCIA`, `TARJETA` y `TERCERO` si faltan |
| `Tag` | `cargo`, `fotoId` y `orden` (para fichas de PERSONA e INSTITUCION) |
| `User` | `cargo` y redes (para `/autor` y `/equipo`) |
| `Story`, `StoryCard` | Nuevas (10.2). La tarjeta guarda la nota, el titular corto, el recorte, el orden y la fecha de caducidad |
| `AdSlot`, `AdCreative` | Nuevas (10.6). La semilla crea los 7 espacios vacíos |
| `VertexCta` | Nueva (10.7) |
| `Subscriber` | `tokenConfirmacion` con hash, `confirmadoEn` y `ultimoEnvio` |
| `Setting` | Nuevas claves: portada (qué nota va en cada espacio), franja "En vivo", URL del canal de WhatsApp, correo de la redacción, `ads.txt`, tope de breves |
| Búsqueda | Extensión `pg_trgm` para el autocompletado y "¿Quisiste decir…?" |

---

## 3. Pantallas

### 3.1 Panel (nuevas)

| Pantalla | Quién |
| --- | --- |
| Portada: nota principal, Lo esencial hoy (5 líneas), franja En vivo, destacadas de Verificamos y Opinión | EDITOR, ADMIN |
| Historias: reordenar tarjetas, fijar "Lo esencial hoy", ajustar el recorte 9:16 | EDITOR, ADMIN |
| Fototeca | Todos. El REDACTOR solo edita lo que subió (D37) |
| Páginas (institucionales y legales) | ADMIN |
| Glosario | EDITOR, ADMIN |
| Publicidad (espacios, creatividades, `ads.txt`) | ADMIN |
| Avisos Vertex | ADMIN |
| Boletín: suscriptores, conteos y el último envío | ADMIN |
| Ajustes (nombre, redes, WhatsApp, correos, verificación de Facebook) | ADMIN |

**En el editor de nota:**
- bloque "Lectura de Vertex" con vista previa
- bloques infográficos como nodos de TipTap, con formulario y vista previa
- pregunta rápida opcional
- casilla "Incluir en historias" con su titular corto
- marca de Breve
- contador de palabras propias

El checklist suma estos puntos:
- "Por qué te importa" editado
- al menos un bloque en las notas de Información
- 300 palabras propias o la marca de Breve
- el tope de breves del día

### 3.2 Portal (todas reemplazan a las páginas mínimas de D9)

**Páginas:**
- `/`
- `/nacional` y `/tabasco`
- `/tabasco/[municipio]`
- `/[seccion]`
- `/[seccion]/[slug]`
- `/tema/[slug]`
- `/autor/[slug]`
- `/equipo`
- `/buscar`
- `/correcciones`
- `/historias/[fecha]`
- las páginas de 14.1 y `/como-medimos`
- `/boletin/confirmar` y `/boletin/baja`
- `/ads.txt`

**Herramientas del lector** (10 y 10.1):
- ajustes de lectura y modo limpio
- Escuchar, Guardar y Compartir
- glosario emergente y fichas de personas
- ¿Te fue útil?
- pregunta rápida con la leyenda fija
- Seguir tema
- Siguiente nota
- barra inferior en el celular

**Funcionamiento:**
- El selector Ambas / Nacional / Tabasco filtra en el navegador y se recuerda en el dispositivo. Así la portada se puede cachear.
- Las etiquetas de 14.3 van en todas las páginas: Open Graph, X, íconos y manifiesto. Si la nota no tiene imagen apta, se genera una imagen social de 1200×630.

---

## 4. Orden de trabajo

Cada paso termina con sus pruebas pasando y un commit.

1. **Base del portal:** CSP del portal y caché (1.1), cabecera, menú, pie, tokens y tipografía del lienzo, y el componente de tarjeta de nota.
2. **Nota completa:** plantilla de 10, Lectura de Vertex manual, bloques infográficos (render en el servidor con SVG y tabla accesible), herramientas del lector y etiquetas para redes.
3. **Listados:** coberturas, municipios (con mapa), secciones, temas y fichas, autores, equipo y búsqueda con autocompletado.
4. **Portada:** sus módulos y la pantalla del panel para armarla.
5. **Imágenes:** fototeca, recortes, Commons y tarjeta tipográfica.
6. **Historias:** visor y panel.
7. **Boletín:** alta, confirmación, baja y envío diario.
8. **Páginas y avisos:** páginas legales e institucionales, glosario, Avisos Vertex y publicidad.
9. **Cierre:** pruebas de punta a punta, revisión con axe en todas las páginas nuevas, revisión contra la sección 15 y `REVISION-FASE-2.md`.

Propongo desplegar a producción al terminar los pasos 2, 4 y 9, para que veas el portal crecer. El portal sigue sin indexarse hasta la Fase 3.

---

## 5. Cómo se prueba

- **Unitarias:**
  - palabras propias y Breve
  - validación de bloques (barras desde cero, porcentajes)
  - reglas de publicidad (cuántos anuncios según el largo de la nota)
  - coincidencia de Avisos Vertex y UTM
  - recortes por punto focal
  - tokens del boletín
  - CSP del portal
- **Integración:**
  - doble confirmación y baja
  - voto único en la pregunta rápida
  - contador de Lo más leído
  - historias que caducan a las 24 h
  - el espacio de publicidad que se vacía solo en su fecha de fin
- **De punta a punta:**
  - un lector recorre la portada, abre una nota, usa las herramientas, se suscribe y confirma (con Mailpit)
  - el editor arma la portada y una historia
  - axe en 0 en todas las páginas públicas, en escritorio y celular

**Criterios de la sección 15 que se cumplen en esta fase:**
- Accesibilidad en las páginas públicas nuevas.
- Publicación con el checklist ampliado.
- Historial con los campos nuevos.

Lighthouse, SEO y la prueba de redes en los depuradores son de la Fase 3.
