-- Extensiones: búsqueda sin acentos (unaccent) y similitud de titulares (pg_trgm, Fase 4).
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Configuración de búsqueda en español que ignora acentos ("elección" = "eleccion").
CREATE TEXT SEARCH CONFIGURATION public.es_sin_acentos (COPY = pg_catalog.spanish);
ALTER TEXT SEARCH CONFIGURATION public.es_sin_acentos
  ALTER MAPPING FOR hword, hword_part, word WITH public.unaccent, pg_catalog.spanish_stem;

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Rol" AS ENUM ('ADMIN', 'EDITOR', 'REDACTOR');

-- CreateEnum
CREATE TYPE "Cobertura" AS ENUM ('NACIONAL', 'TABASCO');

-- CreateEnum
CREATE TYPE "TipoFuente" AS ENUM ('GOOGLE_NEWS_QUERY', 'RSS');

-- CreateEnum
CREATE TYPE "EstadoFeedItem" AS ENUM ('NUEVO', 'DESCARTADO', 'USADO');

-- CreateEnum
CREATE TYPE "TipoNota" AS ENUM ('INFORMACION', 'ANALISIS', 'OPINION', 'VERIFICACION');

-- CreateEnum
CREATE TYPE "EstadoNota" AS ENUM ('BORRADOR', 'EN_REVISION', 'PROGRAMADA', 'PUBLICADA', 'RETIRADA');

-- CreateEnum
CREATE TYPE "OrigenNota" AS ENUM ('MANUAL', 'ASISTIDA_FUENTES', 'CUESTIONARIO');

-- CreateEnum
CREATE TYPE "TipoAiJob" AS ENUM ('DESDE_FUENTES', 'CUESTIONARIO', 'TITULARES', 'RESUMEN', 'SEO', 'HECHOS', 'HISTORIA', 'PREGUNTA', 'RETROALIMENTACION');

-- CreateEnum
CREATE TYPE "EstadoAiJob" AS ENUM ('PENDIENTE', 'EN_PROCESO', 'COMPLETADO', 'ERROR');

-- CreateEnum
CREATE TYPE "TipoTag" AS ENUM ('TEMA', 'PERSONA', 'INSTITUCION', 'MUNICIPIO');

-- CreateEnum
CREATE TYPE "OrigenMedia" AS ENUM ('PROPIA', 'OFICIAL', 'COMMONS', 'AGENCIA', 'TERCERO', 'TARJETA', 'IA_ILUSTRACION');

-- CreateEnum
CREATE TYPE "CanalAuditoria" AS ENUM ('PANEL', 'MCP', 'SISTEMA');

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT,
    "passwordCambiadaEn" TIMESTAMPTZ(3),
    "rol" "Rol" NOT NULL,
    "totpSecret" TEXT,
    "totpActivadoEn" TIMESTAMPTZ(3),
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "fotoId" UUID,
    "bio" VARCHAR(300),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Source" (
    "id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "tipo" "TipoFuente" NOT NULL,
    "url" TEXT,
    "consulta" TEXT,
    "cobertura" "Cobertura" NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "cadaMinutos" INTEGER NOT NULL DEFAULT 10,
    "ultimaLectura" TIMESTAMPTZ(3),
    "ultimoError" TEXT,
    "fallosSeguidos" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Source_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeedItem" (
    "id" UUID NOT NULL,
    "sourceId" UUID NOT NULL,
    "titular" TEXT NOT NULL,
    "resumen" TEXT,
    "url" TEXT NOT NULL,
    "medio" TEXT NOT NULL,
    "fechaPublicacion" TIMESTAMPTZ(3),
    "hashUrl" TEXT NOT NULL,
    "hashTitular" TEXT NOT NULL,
    "clusterId" UUID,
    "estado" "EstadoFeedItem" NOT NULL DEFAULT 'NUEVO',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "FeedItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Cluster" (
    "id" UUID NOT NULL,
    "tituloTema" TEXT NOT NULL,
    "cobertura" "Cobertura" NOT NULL,
    "primeraVez" TIMESTAMPTZ(3) NOT NULL,
    "ultimaVez" TIMESTAMPTZ(3) NOT NULL,
    "numItems" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Cluster_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Section" (
    "id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Section_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Article" (
    "id" UUID NOT NULL,
    "titular" VARCHAR(200) NOT NULL,
    "slug" TEXT NOT NULL,
    "bajada" TEXT,
    "cuerpo" JSONB NOT NULL DEFAULT '{"type":"doc","content":[]}',
    "cuerpoTexto" TEXT NOT NULL DEFAULT '',
    "quePaso" TEXT,
    "porQueImporta" TEXT,
    "queSigue" TEXT,
    "cobertura" "Cobertura",
    "municipioId" UUID,
    "seccionId" UUID,
    "tipo" "TipoNota",
    "estado" "EstadoNota" NOT NULL DEFAULT 'BORRADOR',
    "autorId" UUID NOT NULL,
    "editorId" UUID,
    "imagenId" UUID,
    "publicadaEn" TIMESTAMPTZ(3),
    "actualizadaEn" TIMESTAMPTZ(3),
    "programadaPara" TIMESTAMPTZ(3),
    "retiradaEn" TIMESTAMPTZ(3),
    "motivoRetiro" TEXT,
    "tiempoLectura" INTEGER NOT NULL DEFAULT 0,
    "origen" "OrigenNota" NOT NULL DEFAULT 'MANUAL',
    "iaUsada" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "busqueda" tsvector GENERATED ALWAYS AS (
        setweight(to_tsvector('public.es_sin_acentos'::regconfig, coalesce("titular", '')), 'A') ||
        setweight(to_tsvector('public.es_sin_acentos'::regconfig, coalesce("bajada", '')), 'B') ||
        setweight(to_tsvector('public.es_sin_acentos'::regconfig, coalesce("cuerpoTexto", '')), 'C')
    ) STORED,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Article_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ArticleRevision" (
    "id" UUID NOT NULL,
    "articleId" UUID NOT NULL,
    "numero" INTEGER NOT NULL,
    "snapshot" JSONB NOT NULL,
    "userId" UUID,
    "motivo" TEXT NOT NULL,
    "esCorreccionPublica" BOOLEAN NOT NULL DEFAULT false,
    "textoCorreccion" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "ArticleRevision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ArticleSource" (
    "id" UUID NOT NULL,
    "articleId" UUID NOT NULL,
    "feedItemId" UUID,
    "url" TEXT NOT NULL,
    "medio" TEXT NOT NULL,
    "queDatoAporta" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "ArticleSource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiJob" (
    "id" UUID NOT NULL,
    "tipo" "TipoAiJob" NOT NULL,
    "entrada" JSONB NOT NULL,
    "salida" JSONB,
    "modelo" TEXT NOT NULL,
    "tokensEntrada" INTEGER NOT NULL DEFAULT 0,
    "tokensSalida" INTEGER NOT NULL DEFAULT 0,
    "costoEstimado" DECIMAL(10,6) NOT NULL DEFAULT 0,
    "estado" "EstadoAiJob" NOT NULL DEFAULT 'PENDIENTE',
    "error" TEXT,
    "userId" UUID,
    "articleId" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "AiJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tag" (
    "id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "tipo" "TipoTag" NOT NULL,
    "descripcion" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Tag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Media" (
    "id" UUID NOT NULL,
    "archivo" TEXT NOT NULL,
    "alt" TEXT NOT NULL,
    "credito" TEXT NOT NULL,
    "pieDeFoto" TEXT,
    "ancho" INTEGER NOT NULL,
    "alto" INTEGER NOT NULL,
    "variantes" JSONB NOT NULL DEFAULT '[]',
    "origen" "OrigenMedia" NOT NULL,
    "licencia" TEXT,
    "urlOrigen" TEXT,
    "subidaPorId" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Media_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Subscriber" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "coberturas" "Cobertura"[],
    "confirmado" BOOLEAN NOT NULL DEFAULT false,
    "tokenBaja" TEXT NOT NULL,
    "fechaAlta" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Subscriber_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Page" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "cuerpo" JSONB NOT NULL DEFAULT '{"type":"doc","content":[]}',
    "publicada" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Page_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GlossaryTerm" (
    "id" UUID NOT NULL,
    "termino" TEXT NOT NULL,
    "definicion" VARCHAR(400) NOT NULL,
    "enlace" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "GlossaryTerm_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Redirect" (
    "id" UUID NOT NULL,
    "origen" TEXT NOT NULL,
    "destino" TEXT NOT NULL,
    "codigo" INTEGER NOT NULL DEFAULT 301,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Redirect_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Poll" (
    "id" UUID NOT NULL,
    "articleId" UUID NOT NULL,
    "pregunta" TEXT NOT NULL,
    "opciones" JSONB NOT NULL,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Poll_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PollVote" (
    "id" UUID NOT NULL,
    "pollId" UUID NOT NULL,
    "opcion" INTEGER NOT NULL,
    "huella" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "PollVote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ArticleFeedback" (
    "id" UUID NOT NULL,
    "articleId" UUID NOT NULL,
    "util" BOOLEAN NOT NULL,
    "comentario" VARCHAR(500),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "ArticleFeedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Setting" (
    "id" UUID NOT NULL,
    "clave" TEXT NOT NULL,
    "valor" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Setting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "ultimaVez" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiraEn" TIMESTAMPTZ(3) NOT NULL,
    "revocadaEn" TIMESTAMPTZ(3),
    "userAgent" VARCHAR(300),
    "dispositivoId" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrustedDevice" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "hash" TEXT NOT NULL,
    "userAgent" VARCHAR(300),
    "ultimaVez" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "TrustedDevice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecoveryCode" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "codeHash" TEXT NOT NULL,
    "usadoEn" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "RecoveryCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PasswordResetToken" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiraEn" TIMESTAMPTZ(3) NOT NULL,
    "usadoEn" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "PasswordResetToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Invitation" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiraEn" TIMESTAMPTZ(3) NOT NULL,
    "usadaEn" TIMESTAMPTZ(3),
    "creadaPorId" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Invitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" UUID,
    "accion" TEXT NOT NULL,
    "entidad" TEXT,
    "entidadId" TEXT,
    "detalles" JSONB,
    "canal" "CanalAuditoria" NOT NULL DEFAULT 'PANEL',

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_TagsNota" (
    "A" UUID NOT NULL,
    "B" UUID NOT NULL,

    CONSTRAINT "_TagsNota_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_slug_key" ON "User"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "FeedItem_hashUrl_key" ON "FeedItem"("hashUrl");

-- CreateIndex
CREATE INDEX "FeedItem_hashTitular_idx" ON "FeedItem"("hashTitular");

-- CreateIndex
CREATE INDEX "FeedItem_clusterId_idx" ON "FeedItem"("clusterId");

-- CreateIndex
CREATE INDEX "FeedItem_estado_createdAt_idx" ON "FeedItem"("estado", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Section_slug_key" ON "Section"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Article_slug_key" ON "Article"("slug");

-- CreateIndex
CREATE INDEX "Article_estado_publicadaEn_idx" ON "Article"("estado", "publicadaEn");

-- CreateIndex
CREATE INDEX "Article_estado_programadaPara_idx" ON "Article"("estado", "programadaPara");

-- CreateIndex
CREATE INDEX "Article_autorId_estado_idx" ON "Article"("autorId", "estado");

-- CreateIndex
CREATE INDEX "Article_busqueda_idx" ON "Article" USING GIN ("busqueda");

-- CreateIndex
CREATE INDEX "ArticleRevision_esCorreccionPublica_createdAt_idx" ON "ArticleRevision"("esCorreccionPublica", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ArticleRevision_articleId_numero_key" ON "ArticleRevision"("articleId", "numero");

-- CreateIndex
CREATE INDEX "ArticleSource_articleId_idx" ON "ArticleSource"("articleId");

-- CreateIndex
CREATE INDEX "AiJob_createdAt_idx" ON "AiJob"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Tag_slug_key" ON "Tag"("slug");

-- CreateIndex
CREATE INDEX "Tag_tipo_idx" ON "Tag"("tipo");

-- CreateIndex
CREATE UNIQUE INDEX "Media_archivo_key" ON "Media"("archivo");

-- CreateIndex
CREATE UNIQUE INDEX "Subscriber_email_key" ON "Subscriber"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Subscriber_tokenBaja_key" ON "Subscriber"("tokenBaja");

-- CreateIndex
CREATE UNIQUE INDEX "Page_slug_key" ON "Page"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "GlossaryTerm_termino_key" ON "GlossaryTerm"("termino");

-- CreateIndex
CREATE UNIQUE INDEX "Redirect_origen_key" ON "Redirect"("origen");

-- CreateIndex
CREATE UNIQUE INDEX "PollVote_pollId_huella_key" ON "PollVote"("pollId", "huella");

-- CreateIndex
CREATE INDEX "ArticleFeedback_articleId_idx" ON "ArticleFeedback"("articleId");

-- CreateIndex
CREATE UNIQUE INDEX "Setting_clave_key" ON "Setting"("clave");

-- CreateIndex
CREATE UNIQUE INDEX "Session_tokenHash_key" ON "Session"("tokenHash");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "TrustedDevice_userId_hash_key" ON "TrustedDevice"("userId", "hash");

-- CreateIndex
CREATE INDEX "RecoveryCode_userId_idx" ON "RecoveryCode"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "PasswordResetToken_tokenHash_key" ON "PasswordResetToken"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "Invitation_tokenHash_key" ON "Invitation"("tokenHash");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_userId_createdAt_idx" ON "AuditLog"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "_TagsNota_B_index" ON "_TagsNota"("B");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_fotoId_fkey" FOREIGN KEY ("fotoId") REFERENCES "Media"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedItem" ADD CONSTRAINT "FeedItem_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "Source"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedItem" ADD CONSTRAINT "FeedItem_clusterId_fkey" FOREIGN KEY ("clusterId") REFERENCES "Cluster"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Article" ADD CONSTRAINT "Article_municipioId_fkey" FOREIGN KEY ("municipioId") REFERENCES "Tag"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Article" ADD CONSTRAINT "Article_seccionId_fkey" FOREIGN KEY ("seccionId") REFERENCES "Section"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Article" ADD CONSTRAINT "Article_autorId_fkey" FOREIGN KEY ("autorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Article" ADD CONSTRAINT "Article_editorId_fkey" FOREIGN KEY ("editorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Article" ADD CONSTRAINT "Article_imagenId_fkey" FOREIGN KEY ("imagenId") REFERENCES "Media"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArticleRevision" ADD CONSTRAINT "ArticleRevision_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArticleRevision" ADD CONSTRAINT "ArticleRevision_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArticleSource" ADD CONSTRAINT "ArticleSource_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArticleSource" ADD CONSTRAINT "ArticleSource_feedItemId_fkey" FOREIGN KEY ("feedItemId") REFERENCES "FeedItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiJob" ADD CONSTRAINT "AiJob_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiJob" ADD CONSTRAINT "AiJob_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Media" ADD CONSTRAINT "Media_subidaPorId_fkey" FOREIGN KEY ("subidaPorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Poll" ADD CONSTRAINT "Poll_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PollVote" ADD CONSTRAINT "PollVote_pollId_fkey" FOREIGN KEY ("pollId") REFERENCES "Poll"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArticleFeedback" ADD CONSTRAINT "ArticleFeedback_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrustedDevice" ADD CONSTRAINT "TrustedDevice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecoveryCode" ADD CONSTRAINT "RecoveryCode_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PasswordResetToken" ADD CONSTRAINT "PasswordResetToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_creadaPorId_fkey" FOREIGN KEY ("creadaPorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_TagsNota" ADD CONSTRAINT "_TagsNota_A_fkey" FOREIGN KEY ("A") REFERENCES "Article"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_TagsNota" ADD CONSTRAINT "_TagsNota_B_fkey" FOREIGN KEY ("B") REFERENCES "Tag"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Bitácora de auditoría que no se puede editar (13.1): la app solo inserta y lee.
REVOKE UPDATE, DELETE, TRUNCATE ON "AuditLog" FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'vertex_app') THEN
    REVOKE UPDATE, DELETE, TRUNCATE ON "AuditLog" FROM vertex_app;
  END IF;
END $$;
