-- CreateEnum
CREATE TYPE "TipoAnuncio" AS ENUM ('IMAGEN', 'ADSENSE', 'VERTEX');
-- CreateEnum
CREATE TYPE "VersionAnuncio" AS ENUM ('TODAS', 'ESCRITORIO', 'MOVIL');
-- CreateEnum
CREATE TYPE "CoincidenciaAviso" AS ENUM ('ETIQUETA', 'MUNICIPIO', 'SECCION');
-- CreateTable
CREATE TABLE "AdSlot" (
    "id" UUID NOT NULL,
    "clave" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "ubicacion" TEXT NOT NULL,
    "tamanos" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),
    CONSTRAINT "AdSlot_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "AdCreative" (
    "id" UUID NOT NULL,
    "slotId" UUID NOT NULL,
    "tipo" "TipoAnuncio" NOT NULL,
    "mediaId" UUID,
    "urlDestino" TEXT,
    "alt" TEXT,
    "adsenseSlot" TEXT,
    "version" "VersionAnuncio" NOT NULL DEFAULT 'TODAS',
    "cobertura" "Cobertura",
    "seccionesExcluidas" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "inicio" TIMESTAMPTZ(3),
    "fin" TIMESTAMPTZ(3),
    "pagadoPor" TEXT,
    "monto" DECIMAL(12,2),
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),
    CONSTRAINT "AdCreative_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "VertexCta" (
    "id" UUID NOT NULL,
    "coincidencia" "CoincidenciaAviso" NOT NULL,
    "tagId" UUID,
    "sectionId" UUID,
    "texto" VARCHAR(160) NOT NULL,
    "textoBoton" VARCHAR(40) NOT NULL DEFAULT 'Ver en Vertex',
    "url" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "prioridad" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),
    CONSTRAINT "VertexCta_pkey" PRIMARY KEY ("id")
);
-- CreateIndex
CREATE UNIQUE INDEX "AdSlot_clave_key" ON "AdSlot"("clave");
-- CreateIndex
CREATE INDEX "AdCreative_slotId_activo_idx" ON "AdCreative"("slotId", "activo");
-- AddForeignKey
ALTER TABLE "AdCreative" ADD CONSTRAINT "AdCreative_slotId_fkey" FOREIGN KEY ("slotId") REFERENCES "AdSlot"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "AdCreative" ADD CONSTRAINT "AdCreative_mediaId_fkey" FOREIGN KEY ("mediaId") REFERENCES "Media"("id") ON DELETE SET NULL ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "VertexCta" ADD CONSTRAINT "VertexCta_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "Tag"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "VertexCta" ADD CONSTRAINT "VertexCta_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "Section"("id") ON DELETE CASCADE ON UPDATE CASCADE;
