# Revisión de la Fase 2 · Portal público

1 de diciembre de 2026 · Revisión contra `SPEC.md` (16.2 y 15) y `PLAN-FASE-2.md`.

**Cerrada el 2 de diciembre de 2026** por Rubén ("Vamos a fase 3"). Quedó pendiente de su lado la nota de prueba en producción (subtítulo, bloque e historias). El boletín ya lo probó. Después del cierre se publicaron las cuatro páginas sin datos pendientes (D65), se cargó media@vertexapp.org en Ajustes y la confirmación del boletín ahora agradece y regresa al inicio (D66).

**Pruebas:** 260 unitarias y de integración, y 42 de punta a punta, que incluyen la revisión con axe en escritorio y celular. Todas pasan contra PostgreSQL 16 real y la construcción de producción. Typecheck y lint, sin errores.

## Lo que pide 16.2

| Entregable | Estado | Dónde |
| --- | --- | --- |
| Portada | ✅ | En vivo, Lo esencial hoy (con Escuchar), nota principal, Lo último con filtro, historias, Rumbo a 2027, Tu municipio, Verificamos, Opinión, Entiende el tema, Quién es quién y boletín. Se arma en el panel, en **Portada** |
| Coberturas, municipios y secciones | ✅ | `/nacional`, `/tabasco` (con mapa), `/tabasco/[municipio]` y `/[seccion]` |
| Nota | ✅ | Plantilla de 10, en orden: barra fija, La lectura de Vertex, bloques, texto, fuentes, pregunta, ¿Te fue útil?, seguir temas, boletín, sigue leyendo y siguiente. Columna lateral y barra en el celular |
| Temas, autores y búsqueda | ✅ | `/tema/[slug]` con ficha y línea de tiempo, `/tema` (Quién es quién), `/autor/[slug]`, `/equipo` y `/buscar` con autocompletado y "¿Quisiste decir…?" |
| Páginas de 14.1 | ✅ con datos pendientes | Borradores editables en **Páginas**. Las que tienen [FALTA] no se pueden publicar (D60) |
| Etiquetas para redes (14.3) | ✅ | Open Graph, artículo, X, imagen de 1200×630 (recorte), íconos, manifiesto y verificación de Facebook (Ajustes) |
| Puntos de interacción (10.1) | ✅ | Glosario, fichas, contexto, ¿Te fue útil?, pregunta rápida, seguir tema y siguiente nota. Cada uno se cuenta como evento, sin cookies |
| Historias del día (10.2) | ✅ | Círculos, visor 9:16, gestos, teclado, archivo `/historias/[fecha]` y pantalla **Historias** |
| Fototeca e imágenes (12.6) | ✅ sin IA | Carga masiva, punto focal, recortes, datos de la cámara, Commons y tarjeta tipográfica. La imagen de la fuente llega en la Fase 4 y la visión en la Fase 5 (D54) |
| Boletín con doble confirmación | ✅ | Alta, confirmación, baja de un clic con borrado real y envío de las 7:00 de lunes a viernes |
| La lectura de Vertex manual (10.4) | ✅ | Bloque en el editor; la barra de medios aparece con 3 fuentes clasificadas |
| Bloques infográficos manuales (10.5) | ✅ | 9 tipos, con validación (barras desde cero, sumas, citas ≤ 25 palabras, posturas) |
| Publicidad (10.6) | ✅ | 7 espacios: imagen, AdSense o promoción de Vertex. Panel **Publicidad**, `/ads.txt` y aviso de cookies solo con AdSense |
| Avisos Vertex (10.7) | ✅ | Panel **Avisos Vertex**, con UTM. El panel de conversiones es de la Fase 3 |

## Criterios de la sección 15 que tocan esta fase

- **Accesibilidad:** axe da 0 errores en portada, listados, búsqueda, boletín, correcciones, una nota con todas sus piezas, el visor de historias abierto y todas las pantallas nuevas del panel, en escritorio y celular. El panel se recorre con teclado.
- **Publicación:** el checklist suma estos puntos:
  - "Por qué te importa" de 200 caracteres o menos.
  - 300 palabras propias o la marca de Breve, con su tope diario.
  - Un bloque infográfico en las notas de Información.
  - Bloques completos.
  - Sin marcas [VERIFICAR] ni [FALTA] en los bloques.
- **Historial:** las revisiones guardan La lectura de Vertex, los bloques y "Cómo hicimos esta nota".
- **Seguridad:**
  - La CSP con nonce no bloquea nada en el portal; se revisa en cada corrida.
  - Formularios públicos con campo trampa, tiempo mínimo y límite de solicitudes.
  - Descargas de Commons solo de Wikimedia.
  - Código de AdSense solo de Google.
- **Quedan para la Fase 3** (SEO, rendimiento y redes):
  - Lighthouse.
  - Datos estructurados.
  - Sitemaps.
  - La prueba de redes en los depuradores de Facebook y WhatsApp.

## Correcciones que salieron en el camino

- **D45:** las barras de los gráficos salían vacías en producción por la CSP. Ahora se dibujan en SVG.
- **D52:** sharp corría en su versión WebAssembly en la construcción standalone, que es lenta. Ahora usa la nativa, y subir y procesar fotos es más rápido.
- **D64:** una nota o página con subtítulos H2 o H3 no se podía guardar. Ya se guarda.

## Lo que necesito de ti

1. **Desplegar** en Easypanel. Al arrancar, el worker aplica 4 migraciones nuevas.
2. **Ajustes (panel):**
   - nombre público
   - correo de la redacción y de publicidad
   - redes
   - canal de WhatsApp, si existe
3. **Páginas (panel):**
   - Completa los [FALTA]: responsable legal, domicilio, correos y proveedores.
   - Publica las que ya estén listas: política editorial, cómo verificamos, cómo medimos y cookies no tienen datos pendientes.
   - El aviso de privacidad y los términos esperan la revisión del abogado.
4. **Logo** monocromático en SVG y **lista final de secciones**. Mientras no lleguen, se usa "Vertex" en texto y el ícono provisional (D47).
5. **AdSense:** opcional. Si lo quieres, pon `ADSENSE_CLIENTE=ca-pub-…` en Easypanel. Sin esa variable no hay AdSense ni aviso de cookies.
6. **Revisión en producción:**
   - Publica una nota con subtítulo, un bloque y "Incluir en historias", y mírala en el portal y en las historias.
   - Suscríbete al boletín con tu correo y confirma.
7. **Aprobación:** "Fase 2 cerrada".
