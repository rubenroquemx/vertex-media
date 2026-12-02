# Seguridad

## Cómo reportar una vulnerabilidad

Si encuentras una falla de seguridad en el portal de noticias Vertex (`media.vertexapp.org`), escríbenos en privado:

- El contacto vigente está en https://media.vertexapp.org/.well-known/security.txt
- No abras un issue público ni publiques el detalle hasta que la corrijamos.
- Incluye la página o ruta afectada, los pasos para reproducirla y qué puede lograr quien la aproveche.

Respondemos en un máximo de 5 días hábiles y te avisamos cuando quede corregida.

## Qué está dentro y fuera

- **Dentro:** el portal público, el panel `/admin` y sus rutas `/api`.
- **Fuera:** la app de datos en `vertexapp.org` (es otro sistema), el servidor y su sistema operativo, ataques de denegación de servicio, ingeniería social y reportes automáticos sin una prueba concreta.

## Cómo se protege el código

Las reglas están en la sección 13.1 de `SPEC.md`. En cada cambio, la integración continua (`.github/workflows/ci.yml`) corre:

- `npm audit`, que falla con vulnerabilidades altas o críticas
- escaneo de secretos con Gitleaks
- las pruebas de seguridad: XSS, archivos falsos, matriz de permisos, CSRF, cabeceras y límite de solicitudes (las de SSRF llegan con el recolector, en la Fase 4)
