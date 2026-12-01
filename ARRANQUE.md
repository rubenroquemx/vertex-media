# Cómo arrancar el desarrollo con Claude Code

## 1. Prepara la carpeta (una sola vez)
1. Crea una carpeta vacía en tu computadora, por ejemplo `portal-vertex`.
2. Copia ahí los dos archivos que te mandé: `SPEC.md` y `CLAUDE.md`.
3. Si usas GitHub, crea un repositorio privado para esta carpeta.
4. Abre una terminal en esa carpeta y escribe `claude`.

## 2. Pega este mensaje como primer mensaje en Claude Code

```
Vamos a construir el portal descrito en SPEC.md. Sigue las reglas de CLAUDE.md.

Antes de escribir código:
1. Lee SPEC.md completo.
2. Dame un plan de la FASE 1 (sección 16): estructura de carpetas, servicios de Docker Compose, modelo de Prisma completo de la sección 4, lista de pantallas del panel y orden de trabajo.
3. Haz una lista de contradicciones o dudas que encuentres en SPEC.md, con tu propuesta para cada una.

Espera mi aprobación del plan antes de construir. Solo FASE 1: no empieces el portal público, el recolector ni la IA. La IA se deja con respuestas simuladas.
```

## 3. Durante la fase 1
- Revisa el plan, contesta las dudas y escribe "aprobado".
- Pídele que te muestre el panel funcionando en tu computadora (`docker compose up`) antes de cerrar la fase.
- Al terminar, pídele: "Revisa la fase 1 contra los criterios de la sección 15 y dime qué falta".
- Cuando todo pase, escribe "Fase 1 cerrada, empieza el plan de la fase 2".

## 4. Lo que necesitarás y cuándo
| Cuándo | Qué |
|---|---|
| Fase 1 | Nada externo. Todo corre en tu computadora. |
| Fase 2 | Nombre público del portal, logo SVG monocromático, secciones del menú. |
| Fase 3 (lanzamiento) | Servidor con acceso SSH, registro DNS de `noticias.vertexapp.org`, proveedor de correo (SMTP) y DNS de `boletin.vertexapp.org`, responsable legal y domicilio para el aviso de privacidad. |
| Fase 4 | Lista de RSS y búsquedas de Google News. |
| Fase 5 | Clave de la API de Anthropic (console.anthropic.com) y tope mensual de gasto. Aquí empiezas a pagar la API. |
| Antes de 2027 | Revisión del abogado: encuestas, propaganda en campañas, derecho de réplica. |

## 5. Consejos para que salga con menos errores
- Una fase por conversación. Si la conversación se hace muy larga, abre otra y dile: "Continuamos la fase N. Lee CLAUDE.md, SPEC.md y DECISIONES.md".
- Si cambias una regla, cámbiala primero en el documento maestro, vuelve a exportarlo como `SPEC.md` y dile a Claude Code que lo releyó.
- Pide que haga commit al final de cada tarea que funcione, para poder regresar si algo se rompe.
