# Documento maestro · Portal de noticias Vertex (v1)

Nov 30, 2026 · @Rubén Fabián Roque Guzmán

## 1. Resumen y alcance

La v1 construye solo el portal de noticias de Vertex: un sitio público de política Nacional y de Tabasco, más un panel de administración propio (tipo WordPress, pero sin temas ni plugins) donde se recolectan fuentes, se redactan notas con ayuda de IA y se publican.

**Objetivo:** que una sola persona (Rubén) o un equipo pequeño publique notas originales, verificables y bien posicionadas en poco tiempo, con un diseño fijo optimizado para retención.

**Entra en la v1:**

- Portal público con el diseño del lienzo "v2 · Política Nacional y Tabasco".
- Panel de administración con inicio de sesión y roles.
- Recolector de fuentes: Google News + RSS que define el administrador.
- Bandeja editorial con las notas recolectadas, agrupadas por tema.
- Redacción asistida: la IA escribe una nota nueva a partir de los hechos de varias fuentes, con citas.
- Nota original por cuestionario: el editor da los datos y la IA redacta.
- Editor de texto enriquecido, flujo de publicación, historial de cambios y correcciones públicas.
- Boletín (captura de correos) y SEO para Google News. También: memoria de contexto y línea editorial (7.1–7.4), administración por chat y piloto automático (9.1–9.2), puntos de interacción e historias (10.1–10.2) y funciones distintivas (10.3), según las fases de la sección 16.

**Fuera de la v1 (fases posteriores):** encuestas, estudios, app de clientes, comentarios de lectores, cuentas de lectores, monitor legislativo automático, modo oscuro (se deja preparado en tokens).

**Reglas para quien construye (Claude Code):**

1. Seguir este documento al pie de la letra. Si algo es ambiguo, elegir la opción más simple y dejarla anotada en `DECISIONES.md`.
2. No agregar dependencias que no estén en la sección 2 sin anotar el motivo.
3. Entregar por fases (sección 16). Cada fase termina con sus pruebas pasando.
4. Nunca escribir claves o contraseñas en el código: todo va en variables de entorno.

## 2. Stack técnico y despliegue

Todo en Node.js con TypeScript, en una sola aplicación que sirve el portal público y el panel en `/admin`, más un proceso aparte para las tareas en segundo plano.

| Capa | Tecnología | Por qué |
| --- | --- | --- |
| Runtime | Node.js LTS activa (24.x) + TypeScript estricto | Un solo lenguaje para todo; tipos evitan errores |
| Framework web | Next.js (App Router), versión estable vigente | Páginas generadas en servidor (SSR/ISR) = rápido y bueno para SEO; el panel vive en la misma app |
| Base de datos | PostgreSQL 16 + Prisma ORM | Relacional, búsqueda de texto completo en español, migraciones controladas |
| Cola de tareas | Redis + BullMQ | Recolección de fuentes y llamadas a IA sin bloquear el panel |
| Editor de texto | TipTap (ProseMirror) | Editor enriquecido estable; guarda JSON limpio |
| Lectura de RSS | `rss-parser` | Estándar y sencillo |
| Extracción de texto | `@mozilla/readability` + `jsdom` | Saca el cuerpo de una nota de su página para extraer hechos |
| IA | API de Anthropic (Claude) con su SDK oficial; modelo configurable por variable de entorno | Redacción en español de calidad; se puede cambiar de modelo sin tocar código |
| Imágenes | `sharp` + almacenamiento local en `/storage` (o compatible con S3 después) | Redimensiona a WebP/AVIF en varios tamaños |
| Autenticación | Sesiones con cookie httpOnly + contraseñas con Argon2 + 2FA (TOTP) obligatorio para EDITOR y ADMIN (ver 13.1) | Sin servicios externos |
| Validación | Zod | Valida formularios y respuestas de la IA |
| Pruebas | Vitest (unitarias) + Playwright (de punta a punta) | Cubre lógica y flujos |
| Estilos | CSS Modules o Tailwind con los tokens de la sección 11 | Diseño fijo, sin temas |

**Despliegue en el servidor propio:**

- Docker Compose con cuatro servicios: `web` (Next.js), `worker` (BullMQ), `db` (PostgreSQL) y `redis`.
- Proxy inverso Caddy (o Nginx) con HTTPS automático para el dominio.
- Respaldo diario de la base de datos y de `/storage`, con 14 días de retención.
- Variables de entorno en `.env` (nunca en el repositorio); entregar `.env.example`.
- Requisito mínimo sugerido del servidor: 2 vCPU, 4 GB de RAM, 40 GB SSD. **Pendiente:** confirmar el servidor contratado.

**Variables de entorno mínimas:** `DATABASE_URL`, `REDIS_URL`, `SESSION_SECRET`, `ANTHROPIC_API_KEY`, `AI_MODEL``_WRITER, AI_MODEL_LIGHT, AI_MONTHLY_BUDGET_USD, ENCRYPTION_KEY, SITE_URL (https://noticias.vertexapp.org)`, `STORAGE_PATH`, `SMTP_*` (para el boletín y recuperación de contraseña).

**Zona horaria:** todo el sistema trabaja con la hora de Ciudad de México (`TZ=America/Mexico_City` en todos los contenedores y `APP_TIMEZONE=America/Mexico_City` en la app). La base de datos guarda fechas en UTC (`timestamptz`), y la app las convierte al mostrarlas. Aplica a notas programadas, al boletín de las 7:00, a los topes diarios (el día empieza a las 00:00 de CDMX), al horario del piloto automático y de las alertas, y a los sitemaps y datos estructurados, que publican las fechas en ISO 8601 con su desfase (`-06:00`). Las fechas visibles van en español ("30 de noviembre de 2026, 12:38").

## 3. Arquitectura general y módulos

Un solo repositorio con dos procesos que comparten base de datos y código:

```
Lector ──► Caddy/Nginx (HTTPS) ──► web (Next.js)
                                     ├─ Portal público (SSR/ISR)
                                     └─ /admin (panel editorial)
                                           │
                         PostgreSQL ◄──────┼──────► Redis (colas BullMQ)
                                           │              │
                                       worker ◄───────────┘
                                     ├─ Recolector (Google News + RSS)
                                     ├─ Clusters y extracción de texto
                                     ├─ Tareas de IA (Anthropic API)
                                     ├─ Imágenes (sharp)
                                     └─ Avisos IndexNow, sitemaps, boletín
```

| Módulo | Proceso | Responsabilidad |
| --- | --- | --- |
| Portal | web | Páginas públicas, SEO, etiquetas sociales, puntos de interacción |
| Panel | web | Bandeja, editor, cuestionario, usuarios, páginas, ajustes |
| API interna | web | Rutas `/api/admin/*` con sesión y rol; validación con Zod |
| Recolector | worker | Leer fuentes cada 10 min, deduplicar, agrupar en clusters |
| IA | worker | `ai:draft`, `ai:questionnaire`, `ai:seo`, acciones del editor; registro de costos |
| Publicación | worker | Programadas, revalidar caché, IndexNow, sitemaps, boletín |

Reglas: el portal nunca llama a la IA ni al recolector; todo trabajo lento va a la cola; si el worker se cae, el portal sigue sirviendo notas.

## 4. Modelo de datos

Once tablas principales en PostgreSQL. Todas llevan `id` (UUID), `createdAt` y `updatedAt`; los borrados son lógicos (`deletedAt`).

| Tabla | Campos clave | Notas |
| --- | --- | --- |
| `User` | nombre, email, passwordHash, rol (`ADMIN`, `EDITOR`, `REDACTOR`), totpSecret?, activo | Firma de autor en notas: nombre, foto, bio corta |
| `Source` | nombre, tipo (`GOOGLE_NEWS_QUERY`, `RSS`), url o consulta, cobertura (`NACIONAL`, `TABASCO`), activo, cadaMinutos, últimaLectura, últimoError | Lo administra el ADMIN |
| `FeedItem` | sourceId, titular, resumen, url canónica, medio, fechaPublicación, hashUrl (único), hashTitular, clusterId?, estado (`NUEVO`, `DESCARTADO`, `USADO`) | Solo metadatos; no se publica nunca |
| `Cluster` | tituloTema, cobertura, primeraVez, últimaVez, númItems | Agrupa notas de varios medios sobre el mismo hecho |
| `Article` | titular, slug (único), bajada, cuerpo (JSON TipTap), quéPasó, porQuéImporta, quéSigue, cobertura, municipio?, sección, tipo (`INFORMACION`, `ANALISIS`, `OPINION`, `VERIFICACION`), estado (`BORRADOR`, `EN_REVISION`, `PROGRAMADA`, `PUBLICADA`, `RETIRADA`), autorId, editorId?, imagenId?, publicadaEn?, actualizadaEn?, tiempoLectura, origen (`MANUAL`, `ASISTIDA_FUENTES`, `CUESTIONARIO`) , iaUsada (bool) | La nota del portal |
| `ArticleRevision` | articleId, número, snapshot (JSON), userId, motivo, esCorreccionPublica (bool) | Historial completo; las correcciones públicas se muestran en "Ver cambios" |
| `ArticleSource` | articleId, feedItemId?, url, medio, quéDatoAporta | Cada fuente usada; se muestra al pie de la nota |
| `AiJob` | tipo (`DESDE_FUENTES`, `CUESTIONARIO`, `TITULARES`, `RESUMEN`, SEO, HECHOS, HISTORIA, PREGUNTA, RETROALIMENTACION), entrada (JSON), salida (JSON), modelo, tokensEntrada, tokensSalida, costoEstimado, estado, error?, userId, articleId? | Trazabilidad y control de gasto |
| `Tag` | nombre, slug, tipo (`TEMA`, `PERSONA`, `INSTITUCION`, `MUNICIPIO`) | Para "Seguir tema" y páginas de tema |
| `Media` | archivo, alt (obligatorio), crédito (obligatorio), pieDeFoto, ancho, alto, variantes | Sin alt y crédito no se puede publicar |
| `Subscriber` | email (único), coberturas, confirmado (doble opt-in), tokenBaja, fechaAlta | Boletín "La síntesis de las 7:00" |

Relaciones adicionales: `Article`–`Tag` muchos a muchos; `Cluster` 1–N `FeedItem`. Índices: `Article(slug)`, `Article(estado, publicadaEn)`, `FeedItem(hashUrl)`, búsqueda de texto completo en español sobre titular + bajada + cuerpo plano.

Tablas de apoyo: `Page` (páginas institucionales y legales editables), `GlossaryTerm` (término, definición corta, enlace), `Redirect` (origen, destino, código), `Poll` y `PollVote` (pregunta rápida por nota; voto anónimo con huella hasheada para evitar votos repetidos), `ArticleFeedback` (útil sí/no, comentario opcional), `Setting` (nombre del medio, redes, tope de gasto de IA, verificaciones de dominio). Tablas de los módulos posteriores: Fact (7.1), StyleGuide con versiones y AiFeedback (7.4), Story y StoryCard (10.2), Promise y PromiseUpdate (10.3), Question (10.3), AuditLog (13.1), Session y TrustedDevice (13.1), McpToken (9.1).

El catálogo de los 17 municipios de Tabasco se carga como datos semilla (`seed`). **Pendiente:** confirmar la lista de secciones finales del menú.

## 5. Módulo 1 · Recolector de fuentes

Un proceso en segundo plano lee cada fuente activa según su frecuencia, guarda solo los metadatos de cada nota y las agrupa por tema para la bandeja.

**Tipos de fuente (pantalla Admin → Fuentes):**

- **Consulta de Google News:** el ADMIN escribe una búsqueda (ej. `Congreso de Tabasco`, `Sheinbaum reforma`) y el sistema arma la URL del feed RSS de Google News para México en español (parámetros `hl=es-419`, `gl=MX`, `ceid=MX:es-419`). También se pueden agregar las secciones de Google News que el ADMIN elija.
- **RSS directo:** URL de un feed de un medio. **Pendiente:** Rubén entregará la lista de RSS.
- Botón "Probar fuente": lee el feed en ese momento y muestra las últimas 5 entradas o el error.

**Proceso de cada lectura (tarea `collect:source`):**

1. Descargar el feed con tiempo límite de 15 s, `User-Agent` propio que identifique al portal y respeto a `robots.txt`.
2. Por cada entrada: normalizar la URL (quitar parámetros de rastreo; en los enlaces de Google News, resolver la redirección para guardar la URL original del medio; si no se puede, guardar el enlace tal cual).
3. Descartar duplicados por `hashUrl`; marcar casi duplicados por similitud de titular (trigramas, umbral 0.8).
4. Guardar `FeedItem` con titular, resumen corto del feed, medio, fecha y URL. **No se guarda ni se publica el texto completo de la nota ajena.**
5. Agrupar en `Cluster`: si el titular comparte entidades y palabras clave con un cluster de las últimas 48 h (similitud ≥ 0.6), se une; si no, crea uno nuevo.
6. Registrar errores en la fuente (`últimoError`). Tras 5 fallos seguidos, desactivarla y avisar al ADMIN en el panel.

**Frecuencia:** cada 10 min por defecto, configurable por fuente (mínimo 5 min). Los `FeedItem` sin usar se borran a los 30 días.

**Lectura del texto para la IA:** solo cuando el editor pide redacción asistida (módulo 3), el sistema descarga las páginas de las fuentes elegidas, extrae el texto con Readability y lo usa en memoria para sacar hechos. Ese texto se guarda máximo 7 días en `AiJob.entrada` para auditoría y después se borra. Si un sitio bloquea la descarga, se usa solo el resumen del feed y se avisa al editor.

## 6. Módulo 2 · Bandeja editorial

La bandeja (Admin → Bandeja) muestra los temas del momento, no notas sueltas: cada tarjeta es un `Cluster` con todas las fuentes que lo cubren.

**Cada tarjeta muestra:** título del tema, etiqueta de cobertura (● Nacional / ◆ Tabasco), número de medios que lo cubren, hora de la primera y la última nota, y la lista desplegable de fuentes (medio, titular, hora, enlace que abre en otra pestaña).

**Filtros y orden:**

- Cobertura: Todo, Nacional, Tabasco, un municipio.
- Estado: Nuevos, Descartados, Usados.
- Búsqueda por palabra.
- Orden por defecto: más medios cubriéndolo en las últimas 3 h primero (señal de relevancia); alternativa: más reciente.

**Acciones por tarjeta:**

1. **Redactar con fuentes** → abre el módulo 3 con las fuentes del cluster preseleccionadas (el editor puede quitar o agregar).
2. **Escribir desde cero** → abre el cuestionario (módulo 4) con el tema precargado.
3. **Descartar** → sale de la bandeja (recuperable en el filtro Descartados).
4. **Marcar como seguimiento** → queda fijo arriba y avisa si llegan nuevas fuentes al cluster.

Un tema ya usado muestra la nota del portal que salió de él, para no duplicar cobertura. La bandeja se actualiza sola cada 60 s sin recargar la página.

## 7. Módulo 3 · Redacción asistida desde fuentes

La IA no reescribe una nota ajena: extrae los hechos de varias fuentes, los cruza y redacta una nota nueva con estructura propia, citando de dónde sale cada dato. El resultado siempre llega como borrador para que el editor lo revise.

**Pantalla:** columna izquierda con las fuentes elegidas (mínimo 1, recomendado 2 o más; aviso visible si solo hay una); columna derecha con opciones: cobertura, sección, tipo de contenido (Información o Análisis; nunca Opinión), extensión (corta \~350 palabras, media \~600, larga \~900), enfoque opcional en texto libre y datos propios del editor (opcional). Botón **Generar borrador**.

**Proceso en tres pasos (tarea `ai:draft`):**

1. **Extracción de hechos.** Una llamada por fuente devuelve JSON validado con Zod: lista de hechos (`afirmación`, `quién`, `cuándo`, `dónde`, `cifra?`, `citaTextual?`, `atribuidaA?`), cada uno ligado a su fuente.
2. **Cruce.** El sistema une hechos equivalentes y marca cada uno como `CONFIRMADO` (2 o más fuentes), `UNA_FUENTE` o `CONTRADICTORIO` (fuentes con datos distintos, p. ej. cifras).
3. **Redacción.** Una llamada recibe solo la lista de hechos (no el texto original) y devuelve JSON con: `titular`, 3 titulares alternativos, `bajada`, `quéPasó`, `porQuéImporta`, `quéSigue`, `cuerpo` en párrafos con subtítulos, `citas` (cada párrafo con los ids de los hechos que usa) y la propuesta SEO de la sección 12.

**Reglas del prompt de redacción (fijas en el código):**

- Escribir en español de México, tono informativo y neutral, pirámide invertida, párrafos de 2 a 4 líneas, subtítulo cada 3 o 4 párrafos.
- Usar solo los hechos entregados. Prohibido inventar datos, cifras, fechas, cargos o citas.
- Las citas textuales van entre comillas y atribuidas, tal como vienen en los hechos, y máximo 25 palabras cada una.
- Atribuir al medio los datos que solo tiene una fuente ("de acuerdo con \[Medio\]").
- Si hay hechos contradictorios, decirlo en el texto y marcar `[VERIFICAR]`.
- No adjetivos valorativos sobre personas o partidos; no opinión en notas informativas.

**Controles automáticos antes de entregar el borrador:**

- **Originalidad:** comparar el borrador con el texto de cada fuente. Si comparte una secuencia de 8 o más palabras seguidas fuera de una cita entrecomillada, o la similitud total supera 15%, se regenera una vez; si persiste, se entrega con esos pasajes resaltados en rojo.
- **Hechos sin respaldo:** cualquier número, fecha o nombre propio del borrador que no aparezca en los hechos se resalta como `[VERIFICAR]`.
- **Fuentes:** se crean automáticamente los `ArticleSource` y un bloque "Fuentes" al pie de la nota con enlace a cada medio.

El editor ve el borrador en el editor normal (módulo 5) con los resaltados. No se puede publicar mientras quede un `[VERIFICAR]` o un pasaje en rojo.

### 7.1 Memoria de contexto (archivo propio que alimenta a la redacción)

El sistema guarda lo que el propio portal ya publicó y se lo da a la IA como antecedente al redactar. Así cada nota nueva puede decir "como informamos el 12 de marzo", "es la segunda vez este año que…" o "en la sesión anterior, el diputado votó en contra", con enlace a la nota previa. Eso es lo que más aporta valor propio y la diferencia de una reescritura.

**Qué se guarda (tabla `Fact`), al publicar cada nota:**

- La tarea `ai:facts` extrae los hechos verificados de la nota publicada: qué pasó, quién, dónde, cuándo, cifras y citas textuales con su autor.
- Cada hecho queda ligado a su nota (`articleId`), su fecha, las personas, instituciones, municipios y temas que menciona, y su fuente original.
- Solo entran hechos de notas **publicadas y revisadas por una persona**; nunca de borradores ni de notas de otros medios sin verificar. Si una nota se corrige o se retira, sus hechos se actualizan o se marcan como retirados.
- Fichas vivas: cada persona, institución y tema tiene una ficha que acumula su línea de tiempo (cargos, votaciones, declaraciones, polémicas) a partir de esos hechos. Son las mismas fichas que ve el lector en la nota.

**Cómo se usa al redactar:**

- Antes de `ai:draft` o `ai:questionnaire`, el sistema busca en la memoria los hechos relacionados (mismas personas, tema, municipio; los más recientes primero; máximo 15) y los pasa a la IA como "Antecedentes publicados por nosotros".
- La IA puede usarlos para dar contexto, pero cada antecedente que mencione va con fecha y enlace a la nota original ("como publicó este medio el \[fecha\]"). No puede presentarlos como hechos nuevos ni mezclarlos con la información de hoy sin aclararlo.
- En el editor, un panel lateral **Contexto** muestra esos antecedentes para que el redactor elija cuáles entran y vea contradicciones (por ejemplo, una cifra distinta a la publicada antes), que se marcan como `[VERIFICAR]`.
- Los enlaces a notas previas cuentan como enlazado interno, ayudan al SEO y generan clics (ver 10.1).

**Técnico:** búsqueda con el texto completo de PostgreSQL y coincidencia por entidades (personas, temas, municipios); sin servicios externos en la v1. Si más adelante hace falta búsqueda por significado, se agrega la extensión `pgvector` como decisión registrada en DECISIONES.md. Al arrancar, un script carga como memoria las notas que ya existan.

### 7.2 Reglas contra penalizaciones de Google (obligatorias en el sistema)

Google no castiga el uso de IA: castiga publicar [muchas páginas para manipular el posicionamiento sin ayudar al lector](https://developers.google.com/search/blog/2024/03/core-update-spam-policies), las haga una persona o una máquina. Su guía sobre IA advierte que [generar muchas páginas con IA sin aportar valor puede violar esa política](https://developers.google.com/search/docs/fundamentals/using-gen-ai-content). El sistema hace cumplir cuatro reglas:

1. **Aprobación humana en cada nota.** Nada que pase por la IA se publica sin que un EDITOR lo abra, lo revise y pulse Publicar. La única excepción es el piloto automático (9.2), cuyas notas no se indexan hasta que un editor las revisa. Se guarda quién aprobó y cuánto tiempo tuvo la nota abierta en el editor; si la nota se aprueba en menos de 60 s, se pide confirmar.
2. **Tope diario de publicaciones.** Ajuste en el panel: notas asistidas por IA por día (valor inicial: 30) y por editor (valor inicial: 15). Al llegar al tope, el botón Publicar se bloquea para notas asistidas y se muestra un aviso; las notas 100% manuales no cuentan. El panel muestra el conteo del día.
3. **Cada nota aporta algo propio.** El checklist de publicación exige al menos uno: antecedente de la memoria de contexto (7.1), dato o declaración propia, ángulo de Tabasco o municipio, documento original, o explicación de "por qué importa" escrita o editada por el editor. Si la nota se parece demasiado a una sola fuente (control de originalidad del módulo 3), no se puede publicar.
4. **Nada de páginas delgadas.** Toda nota lleva al menos 300 palabras propias, aunque tenga bloques infográficos. Las que no llegan solo salen como Breve: fuera del sitemap de noticias y con un tope de 30% del día (detalle en 10.5).

También: no se publican dos notas sobre el mismo hecho (el sistema avisa y propone actualizar la existente), y la plantilla de redacción varía la estructura según el tipo de nota para que no todas salgan idénticas.

### 7.3 Modelos de IA por tarea y control de costos

Toda la IA usa la API de Anthropic (Claude). Cada tarea usa el modelo más barato que la hace bien. Los modelos se leen de variables de entorno, nunca escritos en el código, para poder cambiarlos sin tocar nada más.

| Tarea | Modelo | Variable | Modo |
| --- | --- | --- | --- |
| Redacción desde fuentes (`ai:draft`) | Claude Sonnet 5.5 (`claude-sonnet-5-5`) | `AI_MODEL_WRITER` | Inmediato |
| Nota por cuestionario (`ai:questionnaire`) | Claude Sonnet 5.5 | `AI_MODEL_WRITER` | Inmediato |
| Acciones del editor (reescribir párrafo, acortar) | Claude Sonnet 5.5 | `AI_MODEL_WRITER` | Inmediato |
| Extracción de hechos de fuentes (paso 1 del módulo 3) | Claude Haiku 5.5 (`claude-haiku-5-5`) | `AI_MODEL_LIGHT` | Inmediato |
| Palabras clave y SEO (`ai:seo`) | Claude Haiku 5.5 | `AI_MODEL_LIGHT` | Inmediato |
| Titulares alternativos y titular corto de historias | Claude Haiku 5.5 | `AI_MODEL_LIGHT` | Inmediato |
| Hechos para la memoria de contexto (`ai:facts`) | Claude Haiku 5.5 | `AI_MODEL_LIGHT` | Por lotes |
| Agrupación de la bandeja y resúmenes de clusters | Claude Haiku 5.5 | `AI_MODEL_LIGHT` | Por lotes |

**Por lotes:** las tareas que no urgen se envían con la API de lotes de Anthropic (Message Batches), que cuesta la mitad y responde en minutos u horas. Las tareas que el editor espera en pantalla siempre son inmediatas.

**Ahorro adicional:** las instrucciones fijas del sistema (reglas de estilo, política editorial) se envían con caché de prompt para no pagarlas completas en cada llamada.

**Costo estimado** (estimación, no medición; verificar precios vigentes al contratar): con precios de noviembre de 2026, una nota completa con Sonnet para redactar y Haiku para lo demás cuesta alrededor de 3 a 4 centavos de dólar. Con 5 USD de saldo inicial alcanzan para unas 120 a 150 notas; a 10–15 notas diarias, el gasto ronda 15 a 20 USD al mes.

**Control:**

- Cada llamada guarda en `AiJob` el modelo, los tokens y el costo estimado; el panel muestra el gasto del día y del mes por tarea.
- Tope mensual (`AI_MONTHLY_BUDGET_USD`): al llegar al 80% avisa por correo; al 100% bloquea las tareas de IA hasta el siguiente mes o hasta que se suba el tope.
- Además, fijar un límite de gasto en la consola de Anthropic como segunda protección.
- La clave (`ANTHROPIC_API_KEY`) vive solo en el `.env` del servidor.

### 7.4 Línea editorial y retroalimentación

El sistema no "aprende solo": mejora porque Rubén ajusta una guía que la IA recibe en cada redacción. Así él controla qué regla entra.

**Guía de estilo y línea editorial (Admin → Ajustes → Línea editorial):**

- Texto editable por secciones: tono, enfoque del portal, palabras que se usan y que se evitan, cómo se nombra a cada actor político e institución (cargo y nombre la primera vez), uso de cifras y fechas, ejemplos de buen y mal párrafo.
- Máximo 1,500 palabras, con contador. Si crece más, el panel pide resumirla: una guía corta se sigue mejor y cuesta menos.
- Tiene historial de versiones; cada nota guarda con qué versión de la guía se redactó.
- Se envía a Sonnet en cada redacción como parte fija de las instrucciones, con caché de prompt (7.3).

**Retroalimentación sobre notas concretas:**

- Al guardar una nota redactada por IA, el sistema compara el borrador original con la versión final y guarda la diferencia (`AiFeedback`: nota, párrafo, texto de la IA, texto final, motivo).
- El editor puede marcar el motivo con un clic: Tono, Dato incorrecto, Enfoque, Palabra prohibida, Estructura, Otro, y escribir una nota corta.
- Botón "Esto no debe volver a pasar" en cualquier corrección: abre una propuesta de regla para la guía; Rubén la acepta, la edita o la descarta.
- Una vez por semana, Haiku (por lotes) resume las correcciones repetidas y propone hasta 5 reglas nuevas en una pantalla de revisión. Ninguna regla entra a la guía sin aprobación.
- Las correcciones individuales **no** se envían a la IA en cada redacción; solo la guía aprobada. Así el sistema no se vuelve más lento ni más caro con el tiempo.

**Verificación posterior (sin un agente extra):** después de que Sonnet redacta, el propio código revisa que cada cifra, fecha y cita del borrador aparezca en los hechos de las fuentes, el cuestionario o la memoria de contexto; lo que no encuentre se marca `[VERIFICAR]`. Los modelos trabajan como pasos de un proceso fijo que ordena el código y comparten datos por la base de datos; no hay un agente coordinador.

## 8. Módulo 4 · Nota original por cuestionario

El editor no redacta: llena un cuestionario con lo que sabe y la IA escribe la nota completa con esos datos y nada más. Es la vía para notas propias (eventos cubiertos, entrevistas, documentos obtenidos).

**Campos del cuestionario (Admin → Nueva nota → Desde cuestionario):**

| Campo | Tipo | Obligatorio | Ayuda que ve el editor |
| --- | --- | --- | --- |
| ¿Qué pasó? | Texto largo | Sí | El hecho central en tus palabras, aunque sea en desorden |
| ¿Quién? | Lista de personas/instituciones con cargo | Sí | Nombre + cargo exacto; se sugieren etiquetas existentes |
| ¿Dónde? | Municipio (lista) + lugar | Sí | Lista de los 17 municipios + "Nacional" + otro |
| ¿Cuándo? | Fecha y hora | Sí | Por defecto, hoy |
| ¿Por qué / cómo? | Texto largo | No | Causas, contexto, antecedentes que conoces |
| Cifras y datos | Lista de pares dato–fuente | No | Ej. "Presupuesto: 1,200 mdp — Gaceta del Congreso" |
| Citas textuales | Lista: frase + quién la dijo + dónde | No | Se usan entre comillas, sin cambiar una palabra |
| Enfoque | Opciones + texto libre | Sí | Impacto ciudadano, legislativo, electoral, de servicio, de seguimiento |
| ¿Qué sigue? | Texto | No | Próxima fecha, votación o plazo |
| Fuentes / documentos | URLs o archivos PDF | No | Se muestran al pie de la nota |
| Cobertura, sección, tipo | Listas | Sí | Tipo: Información, Análisis u Opinión (en Opinión se pide el autor firmante) |
| Extensión | Corta / media / larga | Sí | \~350 / \~600 / \~900 palabras |
| Notas para la IA | Texto | No | Ej. "no mencionar X", "explicar qué es la mayoría calificada" |

**Generación (tarea `ai:questionnaire`):** el sistema convierte el cuestionario en una lista de hechos con el mismo formato del módulo 3 y usa el mismo prompt de redacción, con estas reglas extra:

- Solo puede usar lo escrito en el cuestionario. Si falta algo para una nota completa (por ejemplo, no hay "qué sigue"), no lo inventa: deja la sección fuera o pone `[FALTA: …]` para que el editor lo complete.
- Las citas se copian exactas.
- En tipo Opinión escribe en primera persona del autor firmante y respeta su postura tal como la describe el campo "Enfoque"; la nota se etiqueta Opinión de forma automática.

**Extras:**

- Botón **Guardar cuestionario como plantilla** (ej. "Sesión del Congreso", "Rueda de prensa") para precargar campos repetidos.
- Dictado por voz en los campos de texto (API del navegador) para llenar el cuestionario desde el celular en el lugar del evento.
- Se guarda el cuestionario original junto a la nota (`AiJob.entrada`) como respaldo de lo que dijo el editor.

## 9. Módulo 5 · Editor, publicación, roles e historial

Toda nota, venga de donde venga, pasa por el mismo editor y el mismo flujo: Borrador → En revisión → Programada o Publicada. Nada sale al portal sin que una persona pulse Publicar, salvo el piloto automático (9.2), cuyas notas no se indexan hasta que un editor las revisa.

**El editor de nota (pantalla de dos columnas):**

- Izquierda: titular, bajada, los tres campos fijos (Qué pasó / Por qué importa / Qué sigue), cuerpo en TipTap con: subtítulos H2/H3, negritas, enlaces, listas, cita destacada, imagen, video incrustado (YouTube, X, Facebook), caja de contexto (enlace relacionado), caja de verificación (veredicto + declaración + explicación), documento adjunto.
- Derecha: estado, cobertura, municipio, sección, tipo, autor, etiquetas, imagen principal (con alt y crédito obligatorios), panel SEO (sección 12), fuentes, vista previa en escritorio y móvil.
- Acciones de IA dentro del editor (cada una muestra antes/después y se acepta o rechaza): "Proponer titulares", "Acortar párrafo", "Revisar ortografía y estilo", "Resumir en puntos clave". Ninguna agrega hechos nuevos.
- Autoguardado cada 10 s y aviso si dos personas abren la misma nota.

**Roles y permisos:**

| Acción | REDACTOR | EDITOR | ADMIN |
| --- | --- | --- | --- |
| Ver bandeja y generar borradores con IA | Sí | Sí | Sí |
| Editar sus propias notas | Sí | Sí | Sí |
| Editar notas de otros | No | Sí | Sí |
| Enviar a revisión | Sí | Sí | Sí |
| Publicar, programar, retirar | No | Sí | Sí |
| Publicar una corrección pública | No | Sí | Sí |
| Administrar fuentes, usuarios, secciones y límites de IA | No | No | Sí |

Al inicio Rubén será ADMIN y hará todo; los roles quedan listos para sumar equipo.

**Checklist que bloquea Publicar** (se muestra en verde o rojo): titular ≤ 110 caracteres; bajada presente; los tres campos fijos llenos; imagen con alt y crédito; al menos una etiqueta; cobertura y tipo elegidos; sin `[VERIFICAR]`, `[FALTA]` ni pasajes en rojo; SEO completo (sección 12).

**Historial y correcciones:**

- Cada guardado manual y cada cambio de estado crea un `ArticleRevision`; se puede comparar dos versiones y restaurar una.
- Al editar una nota ya publicada, el editor elige: "Actualización" (cambia la hora de actualización) o "Corrección" (exige una línea que explique qué se corrigió; aparece en "Ver cambios" de la nota y en la página pública de Correcciones).
- Retirar una nota la quita del portal con código 410 y deja registro del motivo.

**Programación:** fecha y hora futura; una tarea revisa cada minuto y publica las notas cuya hora ya llegó.

### 9.1 Administración desde el chat de Claude (servidor MCP)

El portal expone un servidor MCP propio para que Rubén lo conecte como conector personalizado en la app de Claude y administre el sitio conversando ("dame las notas pendientes", "redacta la 3 y la 5", "pasa esta nota a Congreso").

**Técnico:** ruta `/mcp` (HTTP con streaming) dentro de la app web, con el SDK oficial de MCP para TypeScript. Autenticación OAuth 2.1 ligada a un usuario del panel con rol EDITOR o ADMIN; las herramientas respetan los mismos permisos que el panel. Cada llamada queda en el registro de actividad con la etiqueta "vía Claude". Confirmar al construir que el plan de Claude permita conectores personalizados.

| Herramienta | Qué hace | Confirmación |
| --- | --- | --- |
| `listar_bandeja` | Clusters y notas pendientes, con filtros (cobertura, sección, fecha) | No |
| `listar_notas` | Notas por estado (borrador, en revisión, programada, publicada) | No |
| `ver_nota` | Texto completo, checklist de publicación y SEO | No |
| `redactar_desde_cluster` | Lanza `ai:draft`; deja borrador | No |
| `redactar_desde_cuestionario` | Recibe los campos del cuestionario; deja borrador | No |
| `editar_nota` | Cambia titular, cuerpo, categoría, etiquetas, SEO, imagen | No (queda revisión) |
| `publicar_nota` / `programar_nota` | Publica o programa; falla si el checklist está en rojo | Sí |
| `retirar_nota` / `corregir_nota` | Retira con 410 o publica corrección | Sí |
| `piloto_automatico` | Activa, ajusta o apaga el piloto automático | Sí |
| `estadisticas` | Lecturas, interacciones y gasto de IA | No |

No existe herramienta para borrar definitivamente notas, usuarios ni ajustes de seguridad.

### 9.2 Piloto automático (con límites)

Mientras está activo, el sistema redacta y publica solo desde los clusters de la bandeja, sin revisión humana previa. Por el riesgo con Google y con la credibilidad del medio, tiene estas reglas fijas:

- **Fuera de Google:** toda nota del piloto automático lleva `noindex`, no entra en los sitemaps ni en IndexNow, y su URL canónica es ella misma. Llega al lector por portada, historias, redes y boletín.
- **Etiqueta visible:** "Nota automática, pendiente de revisión editorial" arriba del texto y en el pie de transparencia.
- **Promover:** cuando un editor la revisa y pulsa "Revisada", se quita el `noindex`, entra al sitemap y se avisa por IndexNow. Si en 72 h nadie la revisa, sale de portada (sigue accesible por enlace).
- **Solo categorías y fuentes permitidas:** lista blanca en Ajustes. Nunca en Verificamos, Opinión, Análisis ni notas que mencionen acusaciones, delitos, salud o vida privada de una persona; esas siempre esperan revisión.
- **Requisitos de cada nota:** al menos 2 fuentes en el cluster, control de originalidad aprobado y cero marcas `[VERIFICAR]`; si no cumple, queda como borrador.
- **Tope propio:** máximo de notas automáticas por día (valor inicial: 10), aparte del tope de 7.2, y horario permitido.
- **Apagado de emergencia:** un botón en el panel y la herramienta MCP; además se apaga solo si el gasto de IA llega al tope o si una nota automática recibe una corrección.

## 10. Portal público: páginas y componentes

El diseño de referencia está en el lienzo [Wireframe portal de noticias](https://claude.ai/artifact/3DSh5JMVduTnTSqEQTtXDf), página "v2 · Política Nacional y Tabasco" (Portada y Nota). Es fijo: no hay temas ni constructor de páginas; lo único configurable desde el panel es qué nota va en cada espacio de la portada.

**Páginas y rutas:**

| Ruta | Página | Contenido principal |
| --- | --- | --- |
| `/` | Portada | Selector Ambas/Nacional/Tabasco, franja En vivo, Lo esencial hoy, nota principal, Lo último con filtro, Tu municipio, Verificamos, Opinión, Entiende el tema, boletín |
| `/nacional`, `/tabasco` | Cobertura | Nota destacada + lista cronológica paginada |
| `/tabasco/[municipio]` | Municipio | Notas etiquetadas con ese municipio |
| `/[seccion]` | Sección | Congresos, Elecciones 2027, Verificamos, Opinión, Datos |
| `/[seccion]/[slug]` | Nota | Plantilla de nota (abajo) |
| `/tema/[slug]` | Tema o persona | Todas las notas de la etiqueta, descripción editable y línea de tiempo |
| `/autor/[slug]` | Autor | Foto, bio y notas |
| `/buscar?q=` | Búsqueda | Resultados con conteo, autocompletado y corrección ortográfica básica |
| `/correcciones` | Correcciones | Registro público, lo más reciente arriba |
| `/politica-editorial`, `/como-verificamos`, `/aviso-de-privacidad`, `/quienes-somos` | Estáticas | Editables desde el panel |

**Plantilla de nota (en orden):** cabecera compacta fija con barra de progreso y botón de ajustes de lectura → ruta de navegación → etiquetas de cobertura y tipo → titular → bajada → autor, hora de publicación y de actualización ("Ver cambios"), tiempo de lectura → Escuchar (voz del navegador en la v1) / Guardar / Compartir → imagen destacada → La lectura de Vertex (10.4) → bloques infográficos (10.5) → cuerpo de texto (un enlace relacionado después del 3.er párrafo; espacios de publicidad según 10.6) → fuentes y "Cómo hicimos esta nota" → Seguir temas → boletín → Sigue leyendo (mismo tema, la otra cobertura y un explicador). Columna derecha en escritorio: línea de tiempo del tema (notas con la misma etiqueta principal), Lo más leído y un espacio de publicidad lateral. Esta plantilla reemplaza a la antigua caja "Qué pasó · Por qué importa · Qué sigue".

**Herramientas del lector en la v1:** ajustes de lectura (tamaño de letra A−/A+, guardado en el navegador), modo de lectura limpio, Escuchar, Guardar (en el navegador, sin cuenta), Compartir (WhatsApp, X, Facebook, copiar enlace), glosario emergente (términos que el ADMIN define), fichas de personas al tocar un nombre etiquetado como `PERSONA`. **Para fases siguientes:** monitor legislativo con datos, verificador con base de declaraciones, mapa interactivo de municipios, cuentas de lector y alertas.

**Comportamiento:** responsive desde 360 px; en móvil, barra inferior fija con Escuchar, Guardar, Compartir y Siguiente nota. Lo más leído se calcula con visitas de las últimas 24 h (contador propio en Redis, sin datos personales).

### 10.1 Interacción: lograr al menos un clic por nota sin trucos

La meta es que cada lector haga al menos una acción en la nota. Esa acción debe darle algo a cambio (contexto, otra nota, una respuesta); no se usa ningún truco que esconda el texto solo para forzar el clic.

**Botón "Continuar leyendo": no se usa para cortar la nota.**

- A favor: genera un clic medible y, en móvil, acerca las recomendaciones.
- En contra: interrumpe al lector que sí quería leer, se siente como un truco y no aumenta el regreso al sitio. El regreso depende de que el lector abra una segunda nota.
- Regla: el texto completo siempre se carga en el HTML (así Google lo indexa completo) y se muestra completo. El único contenido plegable es el que el lector decide abrir: "Cómo hicimos esta nota", "Ver cambios" y los comentarios en el futuro.

**Puntos de interacción que sí se construyen (cada uno se mide como evento):**

| Punto | Ubicación | Qué recibe el lector |
| --- | --- | --- |
| Glosario y fichas de personas | Dentro del texto (palabras subrayadas) | Definición o quién es, sin salir de la nota |
| Enlace de contexto | Después del 3.er párrafo | La nota previa que explica el tema |
| ¿Te fue útil? Sí / No | Al terminar el cuerpo | Al responder "No", un campo opcional de qué faltó (alimenta a la redacción) |
| Pregunta rápida (opcional por nota) | Después de "Qué sigue" | Ve el resultado al votar. Siempre con la leyenda "Sondeo no representativo; no es una encuesta" y sin publicarse como dato en las notas |
| Seguir tema | Antes del boletín | Aviso de novedades del tema (en la v1, por el boletín) |
| Siguiente nota | Al final y en la barra móvil | Al llegar al final, se muestra la siguiente nota del mismo tema con un botón grande "Leer siguiente" |
| Escuchar | Arriba de la nota | La nota en audio |

**Cómo se mide:** porcentaje de lecturas con al menos una interacción, clics por punto y recirculación (lectores que abren una segunda nota). Estas cifras aparecen en el panel de analítica por nota, para ver qué funciona y quitar lo que no.

### 10.2 Historias del día (formato tipo estados de WhatsApp)

Una fila de círculos en la portada, justo debajo del selector de edición: **Hoy en Tabasco**, **Hoy en el país**, **Congreso**, **Rumbo a 2027** y una por cada tema activo. Al tocar un círculo se abre a pantalla completa y se ve como un estado, no como un carrusel.

**Cómo se siente (reglas de interacción):**

- Pantalla completa en vertical (9:16), sin menú ni encabezado del sitio; en escritorio, una columna centrada de 9:16 sobre fondo oscuro.
- Barras de progreso arriba, una por tarjeta; cada tarjeta avanza sola en 6 s.
- Tocar el lado derecho = siguiente; lado izquierdo = anterior; mantener presionado = pausa; deslizar a la izquierda o derecha = cambiar a la historia de otra categoría con transición de cubo; deslizar hacia abajo = cerrar.
- Al terminar una historia pasa sola a la siguiente categoría no vista.
- El círculo tiene anillo de color petróleo si hay tarjetas nuevas y gris si ya se vio todo (se recuerda en el navegador).
- Respeta "reducir movimiento": sin animación de cubo y sin avance automático.

**Cada tarjeta es una nota del día:**

- **Diseño minimalista, como un estado:** solo la imagen de fondo, el titular y el ícono de deslizar hacia arriba. Nada más.
- Titular en letra normal (la tipografía del cuerpo, tamaño grande, blanca sobre un degradado oscuro discreto), máximo 90 caracteres. Sin etiquetas, sin hora, sin frase extra, sin créditos encima de la imagen.
- Abajo, al centro, un ícono pequeño de flecha hacia arriba (˄) con animación suave. Deslizar hacia arriba o tocar el ícono abre la nota completa; al volver, la historia sigue donde se quedó.
- Sin botones visibles: ni compartir, ni me gusta, ni menú. Solo una × pequeña y semitransparente arriba a la derecha para cerrar (necesaria en escritorio).
- Los créditos de la imagen y la fuente se muestran en la nota completa, no en la tarjeta.

**Cómo se arma (panel):**

- Automática: cada nota publicada con la casilla "Incluir en historias" crea su tarjeta con el titular corto y la imagen principal recortada a 9:16 (el editor puede ajustar el recorte).
- La IA propone el titular corto; el editor lo cambia antes de publicar, igual que el SEO.
- El editor puede reordenar tarjetas y fijar una tarjeta "Lo esencial hoy" al inicio.
- Las tarjetas caducan a las 24 h; la historia queda archivada en `/historias/[fecha]`.

**Técnico y medición:**

- Componente propio con CSS scroll-snap y gestos táctiles; sin librería de carrusel. Precarga solo la siguiente tarjeta; imágenes AVIF/WebP de máximo 150 KB.
- Accesible: cada tarjeta es texto real (no imagen con texto), lectores de pantalla anuncian "Tarjeta 3 de 7", flechas de teclado y Esc para cerrar.
- Datos: `Story` (categoría, fecha) y `StoryCard` (nota, titular corto, recorte de imagen, orden, caduca).
- Eventos: historias abiertas, tarjetas vistas, porcentaje que llega al final y deslizamientos hacia arriba para leer la nota.
- Va en la fase 2 (portal público).

### 10.3 Funciones distintivas (fase 6)

Tres herramientas que salen de la memoria de contexto (7.1) y que distinguen al portal. Todas usan solo información ya publicada y revisada por el medio.

**A. "Pregúntale a Vertex"** (`/pregunta` y un campo en cada ficha de persona o tema)

- El lector escribe una pregunta ("¿qué ha votado el diputado X sobre agua?") y recibe una respuesta de máximo 120 palabras, armada solo con hechos de notas publicadas, con enlace a cada nota usada.
- Flujo: la base de datos busca los hechos relacionados (igual que 7.1) → Haiku redacta la respuesta solo con esos hechos → el código verifica que cada afirmación tenga su enlace. Si no hay hechos suficientes, responde "No hemos publicado sobre esto" y sugiere notas cercanas; nunca usa conocimiento general ni opina.
- No responde preguntas de opinión o de voto ("¿por quién voto?"); explica que el portal no recomienda candidatos.
- Leyenda fija: "Respuesta generada automáticamente con notas de Vertex; revisa las notas enlazadas".
- Protección: límite de 10 preguntas por hora por lector, máximo 300 caracteres, tope de gasto propio dentro del tope de IA, y respuestas en caché para preguntas repetidas. Las preguntas se guardan (sin datos personales) y el panel muestra las más frecuentes como ideas de notas.

**B. "Dijo antes / dice ahora"**

- Al guardar hechos nuevos (`ai:facts`), Haiku compara cada declaración con las anteriores de la misma persona y tema; si parecen contradecirse, crea una alerta en la bandeja con las dos citas, sus fechas y sus notas.
- Nunca se publica sola: es solo una sugerencia para el editor, que verifica el contexto completo de ambas declaraciones antes de usarla.
- Si se publica, va como nota de tipo ANÁLISIS o VERIFICACIÓN con las dos citas textuales, fechas, enlaces a las fuentes originales y el contexto de cada una, y se pide la postura de la persona aludida.
- Queda fuera del piloto automático.

**C. Seguimiento de promesas** (`/promesas`, filtros por gobierno estatal, municipio y tema)

- Tabla `Promise`: quién la hizo (persona y cargo), texto textual de la promesa, fecha, fuente original (enlace o documento), tema, municipio, estatus (`SIN_AVANCE`, `EN_PROCESO`, `CUMPLIDA`, `INCUMPLIDA`, `SIN_DATOS`), plazo comprometido y fecha de última revisión.
- Cada cambio de estatus exige una nota o documento que lo respalde y lo aprueba un EDITOR; el historial de cambios es público.
- Haiku sugiere en la bandeja cuando una nota nueva parece relacionarse con una promesa ("posible avance"); el editor decide.
- Página de metodología: qué cuenta como promesa, cuándo cambia el estatus y cómo pedir una corrección.
- Cada promesa tiene su propia URL con datos estructurados y se puede compartir.

**Cuidado editorial:** B y C señalan a personas concretas, por lo que pasan siempre por revisión humana y deben aplicarse con el mismo criterio a todos los partidos y actores.

### 10.4 "La lectura de Vertex": tarjeta gráfica en cada nota

Toda nota, aunque nazca de fuentes de otros medios, abre con una tarjeta propia y muy visual, justo debajo del titular y antes del primer párrafo. Es lo que el lector no encuentra en el medio original y es el valor propio que exige 7.2. Se ve completa en un vistazo (máximo 5 segundos de lectura) y ocupa como máximo una pantalla de celular.

La tarjeta sustituye al recuadro gris de "Qué pasó / Por qué importa / Qué sigue" e incluye esos tres campos ("Por qué importa" se muestra como "Por qué te importa"). Referencia visual: lienzo "v2 · Política Nacional y Tabasco", tablero "Nota política con herramientas", anotación 3.

**Bloques de la tarjeta:**

| Bloque | Qué muestra | Gráfico |
| --- | --- | --- |
| Por qué te importa | Una o dos frases (máx. 200 caracteres) sobre el efecto en el lector, escritas desde Tabasco | Ícono grande + texto en negritas |
| Impacto | Nivel 1 a 5 para Tabasco y nivel 1 a 5 nacional | Dos barras de 5 segmentos ("Impacto en Tabasco ■■■□□") |
| A quién afecta | Hasta 4 grupos: tu bolsillo, servicios públicos, seguridad, tu municipio, elecciones 2027, Congreso, empresas, campo | Fila de íconos con etiqueta |
| Cómo lo cuentan los medios | De las fuentes del cluster: cuántas lo presentan de forma favorable, neutral o crítica hacia el actor principal (gobierno, partido o persona que se nombra) | Barra horizontal de tres colores con el conteo ("9 medios: 4 favorable · 3 neutral · 2 crítico") y un marcador ▼ de hacia dónde se inclina la cobertura |
| Qué falta saber | Una pregunta abierta o dato no confirmado | Texto con ícono de signo de interrogación |
| Qué sigue | Próxima fecha clave | Chip con fecha |

**Reglas de la barra "Cómo lo cuentan los medios":**

- Mide el **enfoque de la cobertura de este hecho**, no la ideología de cada medio ni la del portal. Nunca se etiqueta a un medio como "de izquierda" o "de derecha".
- Solo aparece si el cluster tiene al menos 3 fuentes; con menos, se oculta.
- Haiku clasifica cada fuente (favorable / neutral / crítica hacia el actor principal) con una justificación de una línea; el editor revisa y puede corregir cada clasificación antes de publicar.
- Al tocar la barra se abre la lista de medios con su clasificación, la justificación y el enlace a cada nota. Debajo: "Clasificación de Vertex · ¿Cómo lo medimos?" con enlace a `/como-medimos`.
- Colores neutros que no se asocian con partidos: favorable = petróleo claro, neutral = gris, crítico = ámbar oscuro (`--check-mislead`), siempre con la palabra y el número, nunca solo color.
- El mismo criterio para todos los actores y partidos; el panel muestra cada mes cuántas notas por actor salieron favorables, neutrales o críticas, para vigilar sesgos del propio sistema.

**Cómo se llena (panel):**

- Al generar el borrador, Sonnet propone "Por qué te importa" y "Qué falta saber"; Haiku propone impacto, grupos afectados y la clasificación de la cobertura. Todo queda editable en un bloque "Lectura de Vertex" del editor, con vista previa en vivo.
- "Por qué te importa" es obligatorio para publicar y debe tener al menos una edición del editor (cuenta como el valor propio del checklist de 7.2).
- En notas por cuestionario sin otras fuentes, la barra de cobertura se oculta y el resto de la tarjeta se muestra igual.

**Uso fuera de la nota:**

- La tarjeta se puede exportar como imagen 1080×1350 para Instagram y WhatsApp con un botón en el panel, con el logo y la URL corta de la nota.
- En la portada, cada nota destacada muestra el nivel de impacto en Tabasco como una mini barra.

**Técnico:** campos nuevos en `Article`: porQueTeImporta, impactoTabasco (1–5), impactoNacional (1–5), gruposAfectados (lista), queFaltaSaber; tabla `CoverageLean` (articleId, articleSourceId, enfoque, justificacion, revisadoPor). Componente accesible: las barras llevan texto equivalente para lectores de pantalla ("Impacto en Tabasco: 3 de 5"). Va en la fase 5 (IA); la versión manual del bloque, en la fase 2.

### 10.5 Notas estilo infografía: bloques de datos generados por la IA

La nota se lee primero como datos estructurados y después como texto. Orden en la página: titular → La lectura de Vertex (10.4) → 2 a 4 bloques infográficos → texto de la nota → fuentes. Referencia visual: lienzo v2, tablero "Nota política con herramientas", anotaciones 3 y 3b.

**Biblioteca fija de bloques** (la IA solo puede elegir de esta lista; no inventa gráficos):

| Bloque | Cuándo se usa | Datos que necesita |
| --- | --- | --- |
| En cifras | Hay 2 a 4 números clave | Valor, unidad, descripción corta, comparación opcional (▲▼ vs. periodo anterior), fuente |
| Comparativa | Comparar 2 a 6 cantidades de la misma unidad | Etiqueta y valor por barra, unidad, fuente; barras siempre desde cero |
| Votación | Hubo una votación (comisión, pleno, cabildo) | A favor, en contra, abstenciones, ausentes; desglose opcional por partido y legislador |
| Línea de tiempo | El tema tiene antecedentes | 3 a 6 hitos con fecha; los pasados salen de la memoria de contexto (7.1) con enlace |
| Quién dijo qué | Hay posturas enfrentadas | 2 a 4 citas textuales (máx. 25 palabras) con nombre, cargo y fuente; equilibrio entre posturas |
| Mapa de Tabasco | Afecta a municipios concretos | Lista de municipios resaltados y dato por municipio opcional |
| Antes / después | Cambia una ley, tarifa o regla | Filas con "antes" y "ahora" |
| Proceso | Trámite con etapas (iniciativa → comisión → pleno → publicación) | Etapas y cuál es la actual |
| Puntos clave | Siempre disponible como respaldo | 3 a 5 frases cortas con ícono |

**Cómo lo genera la IA:**

- En `ai:draft` y `ai:questionnaire`, Sonnet devuelve, además del texto, un arreglo `bloques` en JSON: tipo de bloque, sus datos y los ids de los hechos que respaldan cada número o cita. Elige de 2 a 4 bloques según lo que haya en los hechos; si no hay datos para un bloque, no lo propone.
- Validación por código (Zod + verificación de 7.4): cada número, fecha y cita del bloque debe existir en los hechos, el cuestionario o la memoria de contexto. Lo que no coincida se marca `[VERIFICAR]` y el bloque no se puede publicar hasta corregirlo.
- Reglas fijas: nada de escalas engañosas (barras desde cero, misma unidad), porcentajes que sumen lo que deben, colores de partido solo en votaciones y siempre con el nombre, y en "Quién dijo qué" al menos una postura de cada lado cuando existan.
- Botón "Sugerir bloques" en el editor para notas escritas a mano o después de editar.

**En el editor:** cada bloque es un nodo propio de TipTap con formulario de datos y vista previa en vivo; se puede reordenar, editar, cambiar de tipo o borrar. El checklist exige al menos un bloque infográfico en notas de tipo Información.

**Render y SEO:**

- Los bloques se dibujan en el servidor como HTML y SVG con texto real, no como imágenes, para que Google lea los números y los lectores de pantalla los anuncien. Cada gráfico lleva una tabla de datos oculta visualmente y accesible.
- Componentes propios con los tokens de diseño (sección 11), sin librerías de gráficos pesadas; respetan el presupuesto de JavaScript de 12.4.
- Cada bloque se puede exportar como imagen 1080×1350 para redes, con logo, fuente y URL corta de la nota.
- El texto de la nota sigue siendo obligatorio: los bloques lo resumen, no lo sustituyen. Google necesita el texto, y también el lector que quiere profundidad. Las reglas de extensión están abajo.

**Equilibrio entre infografía y texto:** la nota *se ve* como infografía arriba y *se lee* como nota abajo.

- **Orden fijo de la página:** titular, imagen, La lectura de Vertex (10.4), bloques infográficos y después el texto completo, con antecedentes, lo que no se sabe y lo que sigue.
- **Piso de 300 palabras propias.** Se cuenta solo el texto de la nota, sin citas entrecomilladas, sin bloques y sin La lectura de Vertex. Lo recomendado son 350 a 600 palabras. El contador está en el editor y en el checklist.
- **Breves.** Una nota con menos de 300 palabras propias solo se puede publicar si el editor la marca como *Breve*. Se muestra con esa etiqueta y sigue indexable en Google, pero queda fuera del sitemap de noticias (12.3) y de IndexNow como nota nueva. Si después se amplía y pasa de 300, el sistema la mete al sitemap de noticias con su `dateModified`.
- **Tope de breves:** como máximo 30% de las notas publicadas en el día (ajustable en el panel), para que el sitio no se llene de páginas delgadas.
- **La IA cumple el piso por defecto:** la extensión "corta" del módulo 3 ya pide \~350 palabras. Si el borrador queda por debajo de 300 palabras propias, se regenera una vez pidiendo más contexto; nunca se rellena con frases vacías. Si no hay hechos suficientes, se entrega como Breve sugerida.
- **Técnico:** campos `palabrasPropias` (calculado al guardar) y `esBreve` (booleano) en `Article`.

**Técnico:** campo `bloques` (JSON validado) en `Article` y en cada `ArticleRevision`; tipo `BLOQUES` en `AiJob`. Fases: los componentes y su edición manual en la fase 2; la generación con IA en la fase 5.

### 10.6 Espacios de publicidad

El portal trae espacios de publicidad fijos que Rubén llena desde el panel. Cada espacio acepta una de tres cosas: **una imagen con enlace**, **código de AdSense** o **nada**. Si un espacio está vacío, no se dibuja nada: ni hueco, ni recuadro, ni la etiqueta "Publicidad".

**Espacios disponibles:**

| Espacio | Dónde | Tamaños sugeridos |
| --- | --- | --- |
| `portada-superior` | Portada, debajo de la nota principal | 970×250 escritorio · 320×100 móvil |
| `portada-medio` | Portada, entre Lo último y Tu municipio | 728×90 · 300×250 |
| `nota-cuerpo-1` | Nota, después del 3.er párrafo del texto | 300×250 · fluido |
| `nota-cuerpo-2` | Nota, después del 7.º párrafo (solo si el texto tiene 9 o más) | 300×250 · fluido |
| `nota-lateral` | Nota, columna derecha en escritorio, fija al bajar | 300×600 · 300×250 |
| `nota-final` | Nota, antes de Sigue leyendo | 728×90 · 300×250 |
| `seccion-lista` | Listados de sección, municipio y tema, cada 8 notas | 728×90 · 300×250 |

**Panel "Publicidad" (solo ADMIN):** por espacio se elige el tipo (vacío, imagen o AdSense), con fechas de inicio y fin opcionales y versión de escritorio y móvil. Con *imagen* se sube el archivo (pasa por el mismo control de archivos de 13.1, se convierte a WebP con sharp), su URL de destino y un texto alternativo; el enlace sale con `rel="sponsored noopener"`. Con *AdSense* se pega el código de la unidad. Se puede filtrar por cobertura (Nacional, Tabasco o ambas) y excluir notas de una sección. Al llegar la fecha de fin, el espacio vuelve a vacío solo.

**Reglas fijas del sistema:**

- Nunca hay publicidad dentro de La lectura de Vertex, entre bloques infográficos, dentro de las historias (10.2) ni en las páginas legales e institucionales.
- Las notas Breves y las de menos de 9 párrafos solo muestran `nota-cuerpo-1`; nunca dos anuncios dentro de un texto corto.
- Todo anuncio lleva arriba la etiqueta "Publicidad" en texto pequeño, con un fondo distinto al de las notas. El contenido pagado con forma de nota sigue la regla de "Contenido patrocinado" (13) y no usa estos espacios.
- Solo unidades manuales: los **anuncios automáticos de AdSense van apagados**, porque insertan anuncios donde quieren (dentro de bloques o de la lectura de Vertex) y rompen el diseño.
- Cada espacio con contenido reserva su alto antes de cargar para no mover la página (CLS de 12.4); el código de AdSense se carga diferido y fuera del presupuesto de JavaScript del contenido. Un espacio vacío no reserva nada.
- En móvil, la publicidad no ocupa más de 30% de la pantalla en ningún momento; nada de anuncios que tapen el contenido, que se abran solos ni con video que suene sin tocarlo.
- El código pegado de AdSense solo se acepta si viene de los dominios de Google para anuncios; se guarda y se inserta tal cual, y la CSP de 13.1 permite solo esos dominios. Cualquier otro script se rechaza.
- `/ads.txt` editable desde el panel (lo pide AdSense); se sirve en la raíz de `noticias.vertexapp.org`.
- Al activar AdSense, el aviso de privacidad (14.2) debe mencionar las cookies de terceros con fines publicitarios, y el portal muestra un aviso breve de cookies con opción de rechazar anuncios personalizados. Mientras no haya AdSense, el portal sigue sin cookies de terceros.

**Campañas políticas (proceso 2027):** si un partido, candidato o gobierno compra un espacio, el anuncio lleva "Publicidad pagada por \[nombre\]" y queda registrado en el panel con quién pagó, monto y fechas. Pendiente revisar con el abogado las reglas del INE y del IEPCT para propaganda en medios digitales durante campañas y veda.

**Técnico:** tablas `AdSlot` (clave, ubicación, tamaños, activo) y `AdCreative` (slotId, tipo IMAGEN/ADSENSE, archivo, URL, alt, código, cobertura, secciones excluidas, inicio, fin, pagadoPor, monto). Conteo de impresiones y clics de los anuncios de imagen con la analítica de 12.5, sin cookies. Fase 2 (espacios y panel); el aviso de cookies se activa solo cuando hay AdSense.

### 10.7 Del portal a la app Vertex

El portal existe también para llevar lectores a la app de datos políticos en `vertexapp.org`. Esto se hace con avisos útiles dentro del contexto de cada nota, nunca con ventanas emergentes.

**Avisos contextuales ("Datos en Vertex"):** una tarjeta pequeña al final de La lectura de Vertex o después de los bloques infográficos, con una frase y un botón. El sistema la arma según la nota:

| Si la nota trata de… | El aviso dice, por ejemplo… |
| --- | --- |
| Un municipio de Tabasco | "Consulta los resultados electorales históricos de Nacajuca en Vertex" |
| Un legislador | "Ve cómo ha votado \[nombre\] en Vertex" |
| Una elección o encuesta | "Compara este dato con el histórico en Vertex" |
| Cualquier otro tema | Aviso general de la sección, o ninguno |

- Las reglas (etiqueta o municipio → texto → URL de destino en la app) se editan en el panel, en "Avisos Vertex". Si no hay regla que coincida, no se muestra nada.
- Máximo un aviso por nota. Nunca dentro de las historias ni en notas de Opinión.
- Es un enlace normal hacia `vertexapp.org` (sin scripts de la app, regla de aislamiento de 13.1), marcado visualmente como "De la casa" para no confundirse con publicidad pagada.

**Medición:** cada enlace hacia la app lleva parámetros UTM (`utm_source=noticias`, `utm_medium=` el lugar del aviso, `utm_campaign=` la sección, `utm_content=` el id de la nota). La analítica de 12.5 cuenta los clics sin cookies, y el panel muestra qué notas, secciones y avisos mandan más visitas a la app. La app mide cuántas de esas visitas se registran.

**Espacios de publicidad vacíos:** siguen sin mostrar nada por defecto (10.6). En el panel existe un cuarto tipo opcional por espacio, "Promoción de Vertex", para usarlo cuando Rubén quiera llenar un espacio libre con un anuncio de la app; nunca se activa solo.

**Técnico:** tabla `VertexCta` (coincidencia por etiqueta, municipio o persona, texto, URL, ubicación, activo, prioridad). Fase 2 (avisos y UTM); el panel de conversiones en la fase 3.

## 11. Sistema de diseño

Paleta "papel, tinta y petróleo": neutros de baja saturación y un solo acento que no se asocia con ningún partido. Se implementa como variables CSS en `tokens.css`; ningún componente usa colores fuera de esta lista.

| Token | Valor | Uso |
| --- | --- | --- |
| `--paper` | #FAFAF7 | Fondo general |
| `--ink` | #1A1D21 | Texto principal, titulares, etiqueta Nacional |
| `--ink-2` | #4A5058 | Bajadas, metadatos, pies de foto |
| `--accent` | #1F5662 | Enlaces, botones, etiqueta Tabasco |
| `--accent-tint` | #E3EEF0 | Cajas de contexto, glosario, municipios |
| `--surface` | #F0F1EC | Bloques y módulos |
| `--line` | #DCDDD8 | Bordes y separadores (nunca texto) |
| `--signal` | #B42318 | Solo "En vivo" y "Última hora" |
| `--opinion-bg` / `--opinion-ink` | #F3ECDD / #5C4419 | Bloques y etiqueta de Opinión |
| `--check-true` / `--check-mislead` / `--check-false` | #1F5662 / #7A4F00 / #9B1C14 | Veredictos de verificación, siempre con ícono y palabra |

**Reglas de color:**

- Proporción 60 papel / 30 tinta / 10 acento.
- Los colores de partidos (guinda, azul, rojo, verde, amarillo, naranja, rosa, dorado) solo aparecen en gráficas electorales, con el nombre del partido junto al color.
- El logo de Vertex en el portal va en su versión monocromática (negro o blanco); el guinda de la marca no se usa en el portal público.
- Modo oscuro: dejar los tokens preparados (`--paper: #121518`, `--ink: #E6E8EA`, `--accent: #7FB3BF`), activarlo en una fase posterior.

**Tipografía (Google Fonts, autoalojadas para rendimiento):**

- Source Serif 4: titulares y cuerpo de nota. Cuerpo 19 px en escritorio y 18 px en móvil, interlineado 1.6, columna de 65 a 75 caracteres.
- Inter: menús, etiquetas, botones, cifras (con números tabulares en tablas). Nunca menos de 12 px.

**Accesibilidad (obligatoria, WCAG 2.2 AA):** contraste mínimo 4.5:1 en todo texto; botones y enlaces táctiles de al menos 44 × 44 px; navegación completa con teclado y foco visible; textos alternativos obligatorios; las etiquetas nunca dependen solo del color (llevan forma ●/◆, ícono o palabra); respetar `prefers-reduced-motion`.

## 12. SEO, rendimiento y analítica

El sistema elige las palabras clave y arma todo el SEO de cada nota de forma automática, pero cada campo queda editable en el panel SEO del editor hasta que se pulse Publicar. Lo técnico del sitio (datos estructurados, sitemaps, velocidad) se genera sin intervención.

### 12.1 Palabras clave automáticas (tarea `ai:seo`)

Se ejecuta al generar un borrador y otra vez con el botón **Recalcular SEO** después de editar.

1. **Detectar entidades** del texto: personas, cargos, instituciones, lugares, leyes o iniciativas, cifras.
2. **Proponer la palabra clave principal**: la frase de 2 a 5 palabras que un lector escribiría en Google para encontrar este hecho (ej. "presupuesto Tabasco 2027", "reforma judicial Senado"), más 3 a 5 secundarias (variantes, nombres completos, preguntas tipo "qué es…").
3. **Usar datos propios cuando existan**: cuando Google Search Console esté conectado (fase 3), priorizar términos que ya traen tráfico al portal. Hasta entonces, la propuesta sale del texto y de los titulares de las fuentes del cluster, que reflejan cómo los medios nombran el tema.
4. **Evitar canibalización**: si otra nota publicada en los últimos 30 días tiene la misma palabra clave principal, avisar y sugerir enlazarla o cambiar el enfoque.

### 12.2 Lo que se genera para cada nota (todo editable)

| Campo | Regla automática |
| --- | --- |
| Título SEO (`<title>`) | Palabra clave principal en los primeros 60 caracteres; total ≤ 65 + " \| Vertex" |
| Titular visible | Puede ser distinto del título SEO; ≤ 110 caracteres; palabra clave al inicio cuando sea natural |
| Slug | Minúsculas, sin acentos ni palabras vacías, ≤ 6 palabras, con la palabra clave; queda fijo al publicar (cambiarlo crea redirección 301) |
| Meta descripción | 140 a 160 caracteres, con la palabra clave y el dato principal |
| Primer párrafo | Debe contener la palabra clave principal (se marca si falta) |
| Subtítulos H2 | Al menos uno con una palabra clave secundaria |
| Imagen | Nombre de archivo y alt descriptivos con la palabra clave cuando corresponda; mínimo 1200 px de ancho |
| Etiquetas | Se sugieren desde las entidades; se reutilizan las existentes antes de crear nuevas |
| Enlaces internos | 2 a 4 sugerencias a notas, temas o explicadores relacionados |
| Open Graph y X | Título, descripción e imagen 1200×630 generados; editables por separado |

**Panel SEO del editor:** semáforo por cada regla (verde, amarillo, rojo), vista previa del resultado en Google y de la tarjeta al compartir en WhatsApp/Facebook. Las reglas en rojo bloquean Publicar; las amarillas solo avisan.

### 12.3 SEO técnico automático del sitio

- Datos estructurados JSON-LD: `NewsArticle` en cada nota (titular, imágenes, `datePublished`, `dateModified`, autor con su página, editor `NewsMediaOrganization` con logo), `BreadcrumbList`, `WebSite` con búsqueda, `Person` en autores y fichas, `ClaimReview` en verificaciones.
- Sitemaps: `sitemap-news.xml` con las notas de las últimas 48 h, sitemap general por mes, sitemap de imágenes; actualizados al publicar.
- URL canónica en todas las páginas; paginación con enlaces normales; `robots.txt` que bloquea `/admin`, `/buscar` y las vistas de vista previa.
- Meta `robots` con `max-image-preview:large` (necesario para imágenes grandes en Discover).
- Feed RSS propio por cobertura y sección.
- Fechas visibles y en el código coinciden; "Actualizado" solo cambia con cambios reales de contenido.
- Redirecciones 301 automáticas al cambiar un slug; notas retiradas devuelven 410.
- `hreflang` no aplica (un solo idioma); `lang="es-MX"` en el HTML.

### 12.4 Rendimiento (metas medidas en móvil)

- Core Web Vitals: LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1.
- Páginas generadas en servidor y cacheadas (ISR); revalidación inmediata al publicar o corregir.
- Imágenes WebP/AVIF con `srcset`, carga diferida salvo la principal; fuentes autoalojadas con `font-display: swap`.
- Espacios de anuncios con alto reservado (evita saltos de diseño).
- Presupuesto: ≤ 150 KB de JavaScript en la página de nota.

### 12.5 Analítica

Plausible o Umami autoalojado (sin cookies, sin banner obligatorio) con eventos: vistas, profundidad de scroll (25/50/75/100%), clics en enlaces relacionados, altas al boletín, uso de Escuchar y Compartir. Panel en el admin con: notas más leídas, recirculación (porcentaje que lee una segunda nota) y lectores que regresan. Conexión con Google Search Console en la fase 3.

### 12.6 Imágenes destacadas: de dónde salen y cómo afectan el SEO

**Por defecto (decisión de Rubén):** al crear un borrador desde la bandeja, el sistema pone como imagen principal la de la nota de origen (su `og:image`, o la primera imagen grande del artículo) y el editor puede cambiarla con un clic.

- El sistema descarga la imagen, la procesa como cualquier otra (recortes, AVIF/WebP) y la guarda con `origen = TERCERO`, la URL de la nota de origen y el nombre del medio.
- Crédito automático y visible: "Foto: \[Medio\]", con enlace a la nota de origen.
- Si el cluster tiene varias fuentes, se toma la imagen de la fuente con mayor resolución; si ninguna tiene imagen de al menos 1200 px, se pasa a las alternativas de abajo.
- Aviso en el panel junto a la imagen: "Imagen de otro medio: puede tener derechos de autor. Reemplázala por una propia u oficial cuando puedas." Y en el panel un contador de notas publicadas con imagen de terceros.
- Botón **Cambiar imagen** que abre la fototeca y las demás alternativas; y botón **Reemplazar en todas** para cambiar de golpe la imagen de un medio si este lo pide.
- Si un medio reclama, el ADMIN puede quitar todas las imágenes de ese medio desde Ajustes → Fuentes en un solo paso; las notas pasan a la tarjeta tipográfica hasta elegir otra.
- Las imágenes de terceros no entran al sitemap de imágenes.
- Riesgo asumido: el crédito no da permiso de uso; el medio dueño puede reclamar o pedir la baja de la nota. La revisión legal (sección 16) debe incluir este punto.

**Alternativas para cambiarla** (el panel las muestra en este orden al pulsar Cambiar imagen):

1. **Fototeca propia** (la mejor opción para SEO y Discover): fotos de Rubén y del equipo. Al crear un borrador, el sistema busca en la fototeca por etiquetas (persona, institución, municipio, tema, evento) y muestra las 6 más relevantes y recientes.
2. **Fotos oficiales con licencia que permita reutilizarlas** (comunicados de gobierno, Congreso, partidos): solo de sitios cuya licencia lo permita; el editor marca la licencia y la URL de origen, y el crédito es obligatorio ("Foto: Congreso de Tabasco").
3. **Wikimedia Commons** para retratos y lugares: el sistema busca por nombre de la persona o lugar y solo muestra imágenes con licencia libre; copia autor, licencia y enlace al crédito automáticamente.
4. **Agencia de fotos contratada** (opcional, si se contrata después): campo para pegar la foto con su crédito.
5. **Tarjeta tipográfica automática** como último recurso: fondo de la paleta, titular corto, etiqueta de cobertura y logo. Sirve para redes, pero rinde menos en Discover.

**Lo que no se hace:**

- No se generan con IA imágenes de personas reales, lugares reales ni hechos que parezcan fotos.
- Ilustraciones con IA solo para temas abstractos (presupuesto, reforma, elecciones en general), siempre con la leyenda "Ilustración generada con IA" y nunca como si fueran fotografías. Va desactivado por defecto; el ADMIN puede activarlo.
- No se reutiliza la misma foto como principal en más de 3 notas del mismo mes (el sistema avisa).

**Fototeca (Admin → Fototeca):**

- Carga masiva desde la computadora o el celular después de cada evento.
- Antes de limpiar los metadatos (13.1), el sistema lee los datos IPTC de la cámara (autor, fecha, descripción) y los guarda en la base de datos; la ubicación GPS no se guarda ni se publica.
- Haiku, con visión, propone el texto alternativo, una descripción y etiquetas de tema y lugar. Las personas se etiquetan a mano o a partir de la descripción que escribe el editor; **no** hay reconocimiento facial.
- Punto focal: el editor toca la zona importante de la foto y el sistema genera los recortes 16:9, 4:3, 1:1 y 9:16 (historias) sin cortar caras.
- Búsqueda por etiqueta, persona, fecha y evento; marca de "ya usada" con enlace a las notas.
- Campos `Media` nuevos: licencia, urlOrigen, autor, puntoFocal, etiquetas, usosEnNotas, origen (`PROPIA`, `OFICIAL`, `COMMONS`, `AGENCIA`, `TARJETA`, `IA_ILUSTRACION`).

**Efecto en el SEO y cómo lo cuida el sistema:**

- **Google Discover** depende mucho de la imagen: se exige mínimo 1200 px de ancho y `max-image-preview:large` (12.3). Las fotos propias y originales funcionan mejor que las repetidas en muchos sitios; el logo o la tarjeta tipográfica rinden menos.
- **Datos estructurados:** el `NewsArticle` lleva la imagen en tres proporciones (16:9, 4:3 y 1:1) generadas de los recortes.
- **Google Imágenes:** nombre de archivo descriptivo, texto alternativo, pie de foto y sitemap de imágenes (12.2 y 12.3) traen tráfico adicional, sobre todo con fotos propias de eventos locales.
- **Redes:** la imagen 1200×630 de Open Graph decide si se ve la vista previa en WhatsApp y Facebook (14.3).
- **Velocidad:** las imágenes se sirven en AVIF/WebP con varios tamaños; la principal no se carga en diferido (12.4).
- **Riesgo legal:** usar fotos ajenas sin permiso puede terminar en reclamos de derechos de autor y en que Google retire las páginas; por eso el crédito y la licencia son obligatorios para publicar.

El checklist de publicación (módulo 5) exige: imagen de al menos 1200 px, texto alternativo, crédito y licencia u origen.

## 13. Reglas legales, éticas y de uso de IA

Estas reglas se programan como restricciones del sistema, no como sugerencias. No sustituyen la revisión de un abogado antes del lanzamiento.

**Derechos de autor y fuentes**

- Los hechos no tienen dueño, pero la redacción de otros medios sí. El sistema nunca publica texto copiado: solo los hechos redactados de nuevo, con el control de originalidad del módulo 3.
- Las citas textuales de terceros llevan comillas, atribución y enlace al medio que las publicó.
- Por decisión de Rubén, la imagen de la nota de origen se usa por defecto con crédito y enlace al medio, y se puede cambiar (ver 12.6); el resto de las imágenes deben ser propias, oficiales con licencia, de agencias contratadas, de dominio público o con licencia libre. El campo crédito es obligatorio.
- Respetar `robots.txt` y los términos de uso de cada fuente; no saltar muros de pago.

**Transparencia sobre la IA**

- Toda nota con `iaUsada = true` muestra al pie: "Esta nota se redactó con apoyo de inteligencia artificial y fue revisada y editada por \[nombre del editor\]".
- La IA solo publica sola en el piloto automático, con los límites de 9.2; nunca firma notas y nunca genera imágenes de personas reales.
- Todas las llamadas a la IA se registran en `AiJob` (entrada, salida, modelo, costo).

**Independencia editorial (marca Vertex)**

- Los estudios y encuestas privados de clientes de Vertex no viven en este sistema ni se publican en el portal.
- Si el portal publica una encuesta propia, debe llevar ficha técnica completa y quién la pagó. **Pendiente:** revisar con un abogado los requisitos del INE y del IEPCT para publicar encuestas electorales durante el proceso 2027.
- Cualquier contenido pagado se etiqueta "Contenido patrocinado" con otro fondo y no entra en Lo último ni en Lo esencial.

**Derecho de réplica**

- En México existe una ley que regula el derecho de réplica frente a los medios. El portal lo atiende con un proceso propio: formulario público en `/replica` (enlazado en el pie, en Correcciones y al final de cada nota con "¿Te mencionamos? Solicita réplica").
- El formulario pide nombre, cargo si aplica, nota a la que responde (URL), qué información considera falsa o inexacta, su texto de réplica y medio de contacto. Pasa por antispam y límite de solicitudes.
- Cada solicitud entra a una bandeja "Réplicas" en el panel con estado (Recibida, En revisión, Publicada, Rechazada con motivo) y un **contador de plazo visible**. Los plazos se configuran en el panel según lo que confirme el abogado; el sistema avisa por correo cuando falte un día y cuando venza.
- Al publicarse, la réplica aparece en la nota original (recuadro "Réplica de \[nombre\]" con fecha, antes de las fuentes) y en una página propia enlazada desde la nota. La nota original registra el cambio en "Ver cambios".
- La IA nunca redacta, resume ni edita una réplica: se publica con el texto de quien la envía, salvo correcciones de formato.
- Todas las solicitudes y respuestas se guardan en `AuditLog`. Tabla `Replica` (articleId, solicitante, cargo, contacto, texto, estado, motivo, recibidaEn, venceEn, publicadaEn). Fase 3.
- **Pendiente:** que el abogado confirme plazos, causas válidas de rechazo y si aplica a medios digitales como este.

**Datos personales**

- Aviso de privacidad conforme a la ley mexicana de protección de datos personales vigente, enlazado en el pie y en el formulario del boletín.
- Boletín con doble confirmación y baja en un clic.
- Analítica sin cookies; no se venden ni comparten datos.

**Límites de gasto de IA:** tope mensual configurable por el ADMIN (AI\_MONTHLY\_BUDGET\_USD, en dólares, ver 7.3), aviso al llegar al 80% y bloqueo de nuevas tareas al 100%.

### 13.1 Seguridad de la aplicación (obligatoria desde la fase 1)

Todo lo de esta sección lo implementa el código del sistema. La seguridad del servidor (firewall, SSH, sistema operativo, certificados TLS, copias de seguridad, protección DDoS) la configura Rubén aparte y queda fuera de este documento. Referencia: OWASP Top 10 y OWASP ASVS nivel 2.

**Acceso y sesiones**

- Contraseñas con Argon2id; mínimo 12 caracteres; se rechazan contraseñas comunes o filtradas (lista local).
- Doble factor (TOTP) obligatorio para EDITOR y ADMIN, con 10 códigos de recuperación de un solo uso. Los secretos TOTP se guardan cifrados (AES-256-GCM, clave en `ENCRYPTION_KEY`).
- Cookie de sesión `__Host-`, HttpOnly, Secure, SameSite=Lax; el ID de sesión cambia al iniciar sesión. Cierre por inactividad a las 8 h y caducidad total a los 7 días. Botón "Cerrar todas mis sesiones" y lista de dispositivos activos.
- Inicio de sesión: mensaje de error genérico (no revela si el correo existe), bloqueo temporal tras 5 intentos fallidos y aviso por correo al entrar desde un dispositivo nuevo.
- Recuperar contraseña: enlace de un solo uso, guardado con hash, válido 30 min; al usarlo se cierran todas las sesiones.
- No hay registro público: los usuarios los crea un ADMIN por invitación.

**Permisos**

- Todo permiso se revisa en el servidor, en cada ruta, acción y herramienta MCP; nunca solo ocultando botones. Por defecto se niega.
- Se revisa también el objeto: un REDACTOR solo edita sus propias notas.
- Prueba automática con la matriz completa rol × acción.

**Entradas, salidas y ataques comunes**

- Validación con Zod de todo lo que entra (formularios, API, MCP, parámetros de URL).
- Base de datos solo con Prisma; SQL directo prohibido salvo plantillas parametrizadas revisadas.
- XSS: el HTML del editor y el que produce la IA se limpia en el servidor con lista blanca de etiquetas antes de guardarse; el JSON-LD se escapa; nada se inserta como HTML sin limpiar.
- CSRF: verificación de origen en todas las acciones que modifican datos y token en los formularios del panel.
- Cabeceras desde la app: Content-Security-Policy con nonce (sin scripts en línea), HSTS, X-Content-Type-Options, Referrer-Policy, Permissions-Policy y `frame-ancestors 'none'` en el panel.
- Redirecciones abiertas prohibidas: solo a rutas internas o a la lista de la tabla `Redirect`.

**Recolector (SSRF y contenido externo)**

- Solo URLs http/https; se bloquean direcciones privadas, locales y de metadatos de la nube, también después de cada redirección (máximo 3).
- Tiempo máximo 10 s y tamaño máximo 5 MB por descarga; nunca se envían cookies ni credenciales.
- El HTML externo solo se procesa como texto con Readability; nunca se muestra tal cual en el panel.

**Archivos subidos**

- Solo JPG, PNG, WebP y AVIF, verificados por su contenido real, máximo 10 MB; SVG subidos prohibidos.
- Toda imagen se vuelve a codificar con sharp (esto elimina datos EXIF, incluida la ubicación GPS) y se guarda con nombre aleatorio.

**IA y contenido de terceros (inyección de instrucciones)**

- El texto de las fuentes se entrega a la IA marcado como datos, nunca como instrucciones; el prompt dice explícitamente que ignore órdenes dentro de las fuentes.
- La IA de redacción no tiene herramientas ni acceso a la base de datos: solo devuelve texto, que se limpia y siempre pasa por las verificaciones de 7.4.
- En el servidor MCP, las acciones de publicar, retirar y piloto automático piden confirmación; los tokens OAuth duran poco, usan PKCE, tienen permisos mínimos y se revocan desde el panel.

**Abuso y formularios públicos**

- Límite de solicitudes con Redis en: inicio de sesión, contacto, boletín, votos de preguntas rápidas, búsqueda, "¿Te fue útil?" y MCP.
- Campo trampa (honeypot) y tiempo mínimo de llenado en formularios; CAPTCHA opcional solo si hay abuso.

**Secretos y datos**

- Secretos solo en variables de entorno; `.env` fuera del repositorio; escaneo de secretos en la integración continua; la clave de Anthropic solo la usa el worker.
- La app usa un usuario de base de datos sin permisos para cambiar tablas; las migraciones usan otro.
- Se guarda lo mínimo de datos personales; borrado real al ejercer derechos ARCO o al darse de baja del boletín.

**Aislamiento entre el portal y la app (dominio compartido `vertexapp.org`)**

- El portal (`noticias.vertexapp.org`) y la app (`vertexapp.org`) no comparten sesiones, cookies, base de datos ni claves. Todas las cookies del portal son solo de su host (prefijo `__Host-`, sin atributo `Domain`); nunca se crea una cookie para `.vertexapp.org`. Se pide lo mismo a la app.
- Cuentas separadas: un usuario del panel del portal no es usuario de la app, y al revés.
- Sin CORS entre ambos: el portal no acepta peticiones con credenciales desde otros orígenes. Los enlaces y gráficas "Datos: Vertex" son enlaces normales o imágenes, nunca scripts de la app cargados en el portal.
- El boletín y los correos del portal se envían desde un subdominio propio (`boletin.vertexapp.org`), con sus propios registros SPF, DKIM y DMARC, para que una queja de spam no afecte los correos de la app (recuperación de contraseña, avisos a clientes). Los correos de cuentas del panel usan el mismo subdominio.
- Despliegue independiente: si el portal falla o se actualiza, la app no se detiene.
- Recomendación para Rubén (fuera del código): renovación automática y bloqueo de transferencia de `vertexapp.org`, porque si el dominio vence caen los dos sitios.

**Registro y errores**

- Bitácora de auditoría que no se puede editar (`AuditLog`): inicios de sesión, cambios de rol, publicaciones, retiros, cambios de ajustes, piloto automático y acciones vía MCP. Visible para ADMIN.
- Los errores nunca muestran detalles técnicos al usuario; los registros no guardan contraseñas, tokens ni datos personales.
- Aviso por correo al ADMIN ante: cambio de rol, nuevo ADMIN, desactivación del doble factor y más de 20 inicios de sesión fallidos en una hora.

**Dependencias y pruebas**

- Versiones fijas con archivo de bloqueo; `npm audit` y actualizaciones automáticas revisadas en la integración continua; la integración falla con vulnerabilidades altas o críticas.
- Pruebas de seguridad automáticas: XSS en editor y comentarios de la IA, SSRF hacia 127.0.0.1 y 169.254.169.254, archivos falsos, matriz de permisos, CSRF y límite de solicitudes.
- Antes de salir a producción: escaneo con OWASP ZAP sin hallazgos altos, revisión con la lista de OWASP ASVS nivel 2 y `SECURITY.md` con cómo reportar vulnerabilidades (`/.well-known/security.txt`).

### 13.2 Monitoreo, alertas y entorno de pruebas

Que Rubén se entere de una falla antes que los lectores. Todo esto es de la aplicación; el monitoreo del servidor queda de su lado.

**Página de estado en el panel** (`/admin/estado`): semáforo por componente con la hora de la última vez que funcionó bien.

| Qué se vigila | Se alerta cuando |
| --- | --- |
| Sitio público | `/api/salud` no responde o tarda más de 3 s, revisado cada minuto desde el worker y desde un servicio externo gratuito de monitoreo |
| Base de datos y Redis | No conectan o las consultas superan 1 s |
| Recolector | Ninguna fuente trae notas en 2 h en horario de 6:00 a 23:00, o una fuente falla 5 veces seguidas (se pausa sola) |
| Colas | Más de 50 trabajos esperando o un trabajo atorado más de 15 min |
| IA | 3 errores seguidos de la API, o el gasto llega a 80% y 100% del tope (7.3) |
| Publicación | Una nota programada no salió a su hora; el sitemap de noticias no se regeneró en 1 h; IndexNow responde con error |
| Piloto automático | Se apagó solo (9.2) |
| Seguridad | Muchos inicios de sesión fallidos, sesión desde un país nuevo, cambio de permisos (13.1) |
| Respaldos | El respaldo diario no terminó o pesa mucho menos que el anterior |
| Certificado HTTPS | Vence en menos de 14 días |

**Canales de alerta:** correo y Telegram (bot propio con `TELEGRAM_BOT_TOKEN` y `TELEGRAM_CHAT_ID`), configurables por tipo de alerta. Una misma alerta no se repite más de una vez cada 30 min; llega otro aviso cuando se resuelve.

**Errores de la aplicación:** se registran con contexto (ruta, usuario, id del trabajo) sin datos personales ni secretos; panel con los errores más frecuentes del día. Opcional: Sentry o GlitchTip autoalojado, con la variable `SENTRY_DSN`.

**Entorno de pruebas (staging):** una segunda copia en `pruebas.noticias.vertexapp.org` con su propia base de datos y Redis, protegida con contraseña, `noindex` en todo y `robots.txt` que bloquea todo; no avisa a IndexNow, no envía boletín, no publica en redes y usa un tope de gasto de IA pequeño. Los cambios se prueban ahí antes de pasar al sitio real. Se puede cargar una copia del sitio real con correos y datos personales borrados.

**Fase:** página de salud y alertas básicas en la fase 1; el resto en la fase 3.

## 14. Páginas obligatorias, redes sociales y alta en Google News y agregadores

El portal sale a producción con todo lo que piden Google y los agregadores ya construido: páginas de transparencia, etiquetas para redes, mapas del sitio y datos estructurados. El registro en cada plataforma lo hace Rubén a mano con la lista de 14.4.

### 14.1 Páginas institucionales y legales (editables desde el panel)

Google pide que un medio muestre [fechas y firmas claras, información sobre autores, medio y editor](https://support.google.com/news/publisher-center/answer/6204050), además de información de la empresa y datos de contacto. Por eso estas páginas son parte de la v1 y se enlazan en el pie de todas las páginas.

| Página | Ruta | Contenido mínimo |
| --- | --- | --- |
| Quiénes somos | `/quienes-somos` | Qué es el medio y su misión; que pertenece a Vertex (razón social o persona física responsable, domicilio fiscal); cobertura (Nacional y Tabasco); director o responsable editorial con foto y bio; año de fundación |
| Equipo | `/equipo` | Cada autor y editor con foto, cargo, bio corta y redes; enlaza a `/autor/[slug]` |
| Contacto | `/contacto` | Correo de la redacción (no genérico), teléfono o WhatsApp, domicilio, formulario con antispam; correo distinto para publicidad |
| Política editorial | `/politica-editorial` | Independencia de la redacción frente a los servicios de Vertex, separación de información y opinión, uso de fuentes, uso de IA con revisión humana, contenido patrocinado |
| Cómo verificamos | `/como-verificamos` | Método, escala de veredictos y cómo pedir una verificación |
| Correcciones | `/correcciones` | Política de correcciones y registro público (lo genera el sistema) |
| Aviso de privacidad | `/aviso-de-privacidad` | Ver 14.2 |
| Términos y condiciones | `/terminos-y-condiciones` | Uso del sitio; propiedad intelectual de los contenidos y cómo citarlos; enlaces a terceros; limitación de responsabilidad; contenidos de opinión bajo responsabilidad de sus autores; ley aplicable y tribunales (Villahermosa, Tabasco); fecha de última actualización |
| Política de cookies | `/cookies` | Qué se guarda en el navegador (preferencias de lectura, notas guardadas) y que la analítica no usa cookies |
| Publicidad | `/publicidad` | Contacto comercial y reglas del contenido patrocinado |

### 14.2 Aviso de privacidad (requisitos)

Aplica la nueva Ley Federal de Protección de Datos Personales en Posesión de los Particulares, publicada en el DOF el 20 de marzo de 2025; la autoridad ahora es la [Secretaría Anticorrupción y Buen Gobierno](https://kpmg.com/mx/es/tendencias/2025/04/flash-nueva-ley-federal-de-proteccion-de-datos-personales-en-posesion-de-los-particulares.html), que sustituyó al INAI. El aviso debe incluir como mínimo:

- Identidad y domicilio del responsable (Rubén Fabián Roque Guzmán o la razón social de Vertex).
- Datos que se recaban: correo del boletín, datos del formulario de contacto, datos de cuentas del panel.
- Finalidades primarias (enviar el boletín, responder contactos) y secundarias (estadísticas), con opción de negarse a las secundarias.
- Transferencias a terceros (proveedor de correo, servidor) y si requieren consentimiento.
- Medios para ejercer derechos ARCO y revocar el consentimiento: correo y plazo de respuesta.
- Uso de tecnologías de rastreo (cookies y similares) y cómo desactivarlas.
- Cómo se avisará de cambios al aviso.
- Versión corta junto a cada formulario y enlace a la versión completa.

**Pendiente:** que un abogado revise el aviso y los términos antes de publicar; el sistema solo deja las páginas listas para editar.

### 14.3 Etiquetas para redes sociales (automáticas en cada página)

- Open Graph: `og:type` (`article` en notas, `website` en el resto), `og:title`, `og:description`, `og:url`, `og:image` (1200×630, con `og:image:alt`, `og:image:width`, `og:image:height`), `og:site_name`, `og:locale` = `es_MX`.
- Artículo: `article:published_time`, `article:modified_time`, `article:section`, `article:tag`, `article:author`.
- X: `twitter:card` = `summary_large_image`, `twitter:site`, `twitter:creator` (usuario del autor si lo tiene).
- Facebook: verificación de dominio en el Business Manager (meta de verificación configurable en el panel).
- WhatsApp y Telegram usan Open Graph; la imagen principal debe pesar menos de 300 KB para que se muestre la vista previa.
- Imagen social automática: si la nota no tiene imagen propia apta, se genera una tarjeta con titular, etiqueta de cobertura y logo monocromático.
- Íconos y manifiesto: favicon SVG + PNG, `apple-touch-icon`, `manifest.webmanifest`.

### 14.4 Alta en buscadores y agregadores (lista para Rubén)

1. **Google Search Console:** verificar la propiedad del dominio por DNS y enviar `sitemap.xml` y `sitemap-news.xml`. El sitemap de noticias sigue el formato de Google: [solo notas de los últimos dos días y máximo 1,000 por archivo](https://developers.google.com/search/docs/crawling-indexing/sitemaps/news-sitemap?hl=es), con las etiquetas obligatorias `news:publication`, `news:name`, `news:language` (`es`), `news:publication_date` y `news:title`.
2. **Google News / Publisher Center:** la inclusión en Google News es automática para sitios que cumplen sus políticas; Publisher Center sirve para registrar el medio, logo, secciones y verificar la propiedad. Requisitos que el sistema ya cumple: contenido original, firmas y fechas, páginas de transparencia, sin contenido engañoso y con la publicidad que no supere al contenido.
3. **Bing Webmaster Tools + Bing News PubHub:** verificar el sitio y, desde ahí, solicitar la inclusión en Bing News; PubHub [ahora vive dentro de Bing Webmaster Tools](https://searchengineland.com/bing-news-pubhub-moves-to-bing-webmaster-tools-380070). Esto también alimenta Microsoft Start/MSN.
4. **IndexNow:** el sistema avisa automáticamente a Bing y a los buscadores compatibles cada vez que publica, actualiza o retira una nota (clave en `/[clave].txt`).
5. **Feeds RSS** por cobertura y sección, válidos y con imagen, para Flipboard, Feedly, NewsBreak y lectores de noticias; registrar el medio en Flipboard manualmente.
6. **Google Discover:** no requiere registro; depende de imágenes grandes (`max-image-preview:large`), titulares claros sin clickbait y buen rendimiento.
7. **Apple News:** hasta donde se sabe, no está disponible para lectores en México; confirmarlo antes de descartarla.

**Antes de pedir el alta (contenido de arranque):** de 30 a 50 notas originales publicadas a lo largo de al menos dos semanas, con firma y repartidas entre Nacional, Tabasco y varias secciones (recomendación propia, no un requisito oficial). Además: todas las páginas de 14.1 en línea, perfiles de autor completos, HTTPS activo, sin errores en la prueba de resultados enriquecidos de Google y Core Web Vitals en verde. Durante el arranque se recomienda no usar el piloto automático y dejar las Breves por debajo de 20%.

**Dominio:** el portal vive en `https://noticias.vertexapp.org`; en Search Console se verifica como propiedad de dominio (`vertexapp.org`, cubre el subdominio) y además se envían los sitemaps del subdominio. Todas las URLs absolutas salen de la variable `SITE_URL`.

## 15. Criterios de aceptación y pruebas

Una fase está terminada solo cuando todas sus pruebas pasan en la integración continua y los criterios de esta tabla se cumplen en el servidor de pruebas.

| Área | Criterio verificable |
| --- | --- |
| Recolector | Una fuente RSS válida crea `FeedItem` en ≤ 1 ciclo; la misma URL nunca se guarda dos veces; 5 errores seguidos desactivan la fuente |
| Bandeja | Dos notas de medios distintos sobre el mismo hecho quedan en un solo cluster (prueba con 10 pares preparados, ≥ 8 aciertos) |
| IA desde fuentes | El borrador no contiene secuencias de 8+ palabras copiadas fuera de comillas; todo número o nombre sin respaldo aparece como `[VERIFICAR]`; cada párrafo tiene sus fuentes |
| Cuestionario | Con un cuestionario sin "qué sigue", la nota no inventa ese dato; las citas salen idénticas |
| Publicación | No se puede publicar con checklist en rojo; un REDACTOR no ve el botón Publicar; programar a una hora publica en ± 1 min |
| Historial | Toda edición crea revisión; una corrección pública aparece en la nota y en `/correcciones` |
| SEO | Cada nota pasa la Prueba de resultados enriquecidos de Google sin errores; `sitemap-news.xml` solo lista notas de las últimas 48 h; cambiar un slug crea 301 |
| Redes | La vista previa de una nota se ve completa en el depurador de Facebook y al pegarla en WhatsApp |
| Rendimiento | Lighthouse móvil ≥ 90 en Rendimiento, Accesibilidad, Buenas prácticas y SEO en portada y nota |
| Accesibilidad | 0 errores en axe-core en las páginas públicas; todo el panel usable con teclado |
| Seguridad | Contraseñas con Argon2; bloqueo tras 5 intentos fallidos; cabeceras CSP, HSTS y X-Frame-Options; `/admin` fuera de los sitemaps y con `noindex` |
| Costos IA | Al llegar al tope mensual, las tareas de IA se bloquean con mensaje claro |

**Pruebas mínimas:** unitarias de las reglas de originalidad, slug, SEO y permisos; de punta a punta (Playwright) del flujo completo: fuente → bandeja → borrador con IA → edición → publicación → nota visible con datos estructurados. En las pruebas, la IA se sustituye por respuestas simuladas para no gastar ni depender de la red.

## 16. Fases de entrega y pendientes por decidir

Seis fases, cada una desplegable y probada antes de pasar a la siguiente. El portal puede salir al público al cerrar la fase 3.

1. **Base:** proyecto Next.js + TypeScript, Docker Compose, PostgreSQL con el modelo de datos, tokens de diseño, autenticación con roles, CRUD de notas con editor TipTap, flujo de estados e historial.
2. **Portal público:** portada, coberturas, municipios, secciones, nota, temas, autores, búsqueda, páginas institucionales y legales (14.1), etiquetas para redes (14.3), puntos de interacción (10.1), historias del día (10.2), fototeca y flujo de imágenes destacadas (12.6; las sugerencias con IA llegan en la fase 5), boletín con doble confirmación.
3. **SEO y lanzamiento:** datos estructurados, sitemaps, RSS, IndexNow, redirecciones, metas de rendimiento y accesibilidad, analítica. Al cerrar: checklist de 14.4 y salida a producción.
4. **Recolector y bandeja:** fuentes Google News y RSS, deduplicación, clusters, bandeja editorial.
5. **IA:** redacción desde fuentes con control de originalidad, nota por cuestionario, SEO automático (`ai:seo`), acciones de IA en el editor, memoria de contexto (7.1), reglas antipenalización (7.2), modelos y costos (7.3), línea editorial y retroalimentación (7.4), administración por chat y piloto automático (9.1–9.2).
6. **Funciones distintivas:** Pregúntale a Vertex, Dijo antes / dice ahora y Seguimiento de promesas (10.3). Requiere la memoria de contexto con suficientes notas publicadas.

Si se quiere usar la IA desde el lanzamiento, las fases 4 y 5 pueden ir antes de la 3. El sitio no se registra en Google News hasta que todo esté probado.

**Pendientes por decidir (Rubén):**

- [ ] Dominio: decidido `noticias.vertexapp.org` para el portal (la raíz `vertexapp.org` es la app de datos). Pendiente: crear el registro DNS del subdominio (va en `SITE_URL`).
- [ ] Datos del servidor contratado: sistema operativo, RAM, acceso SSH.
- [ ] Lista de RSS y búsquedas iniciales de Google News.
- [ ] Nombre público del portal (¿"Vertex" solo o "Vertex Noticias"?) y logo monocromático en SVG.
- [ ] Lista final de secciones del menú.
- [ ] Responsable legal para el aviso de privacidad (persona física o razón social) y domicilio.
- [ ] Clave de la API de Anthropic (decidido: toda la IA del portal usa Claude por API desde el inicio; el plan Pro no incluye API, se contrata aparte en console.anthropic.com cuando empiece la construcción) y tope mensual de gasto de IA. Mientras no exista la clave, las fases 1 a 4 se construyen y prueban con respuestas simuladas; el botón de IA muestra "IA no configurada" en lugar de fallar.
- [ ] Confirmar si el plan Pro de Claude permite agregar conectores personalizados (Configuración → Conectores → agregar uno personalizado). Si no lo permite, la administración por chat (9.1) se deja para después y todo se maneja desde el panel; no bloquea ninguna otra fase.
- [ ] Proveedor de correo para el boletín (SMTP) y registros DNS de `boletin.vertexapp.org` (SPF, DKIM, DMARC).
- [ ] Revisión legal de aviso de privacidad, términos y reglas para publicar encuestas en el proceso electoral 2027.
