#!/bin/sh
# Se ejecuta una sola vez, cuando el volumen de la base de datos está vacío.
# Crea dos usuarios (13.1): vertex_migrate es dueño de las tablas y corre las migraciones;
# vertex_app solo lee y escribe datos, no puede crear ni cambiar tablas.
set -eu

: "${APP_DB_PASSWORD:?Falta APP_DB_PASSWORD}"
: "${MIGRATE_DB_PASSWORD:?Falta MIGRATE_DB_PASSWORD}"

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres \
  -v app_pw="$APP_DB_PASSWORD" -v mig_pw="$MIGRATE_DB_PASSWORD" <<'SQL'
-- CREATEDB solo para que `prisma migrate dev` pueda crear su base temporal de comparación.
CREATE ROLE vertex_migrate LOGIN CREATEDB PASSWORD :'mig_pw';
CREATE ROLE vertex_app LOGIN PASSWORD :'app_pw';
CREATE DATABASE vertex OWNER vertex_migrate ENCODING 'UTF8' TEMPLATE template0;
SQL

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname vertex <<'SQL'
REVOKE ALL ON DATABASE vertex FROM PUBLIC;
GRANT CONNECT, TEMPORARY ON DATABASE vertex TO vertex_app;
GRANT CONNECT ON DATABASE vertex TO vertex_migrate;
ALTER SCHEMA public OWNER TO vertex_migrate;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO vertex_app;
-- Extensiones que usan las migraciones (búsqueda por similitud y sin acentos)
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;
SQL

# Todo lo que cree vertex_migrate queda disponible para la app, sin permisos de estructura.
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname vertex <<'SQL'
ALTER DEFAULT PRIVILEGES FOR ROLE vertex_migrate IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO vertex_app;
ALTER DEFAULT PRIVILEGES FOR ROLE vertex_migrate IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO vertex_app;
ALTER DEFAULT PRIVILEGES FOR ROLE vertex_migrate IN SCHEMA public
  GRANT EXECUTE ON FUNCTIONS TO vertex_app;
SQL
