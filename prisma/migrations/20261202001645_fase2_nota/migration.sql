-- CreateEnum
CREATE TYPE "EnfoqueCobertura" AS ENUM ('FAVORABLE', 'NEUTRAL', 'CRITICO');

-- AlterTable
ALTER TABLE "Article" ADD COLUMN     "bloques" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "esBreve" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "gruposAfectados" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "impactoNacional" INTEGER,
ADD COLUMN     "impactoTabasco" INTEGER,
ADD COLUMN     "incluirEnHistorias" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "metodo" TEXT,
ADD COLUMN     "palabrasPropias" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "queFaltaSaber" TEXT,
ADD COLUMN     "tituloCorto" VARCHAR(90);

-- AlterTable
ALTER TABLE "Tag" ADD COLUMN     "cargo" VARCHAR(160),
ADD COLUMN     "fotoId" UUID;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "cargo" VARCHAR(120),
ADD COLUMN     "redes" JSONB NOT NULL DEFAULT '{}';

-- CreateTable
CREATE TABLE "CoverageLean" (
    "id" UUID NOT NULL,
    "articleId" UUID NOT NULL,
    "articleSourceId" UUID NOT NULL,
    "enfoque" "EnfoqueCobertura" NOT NULL,
    "justificacion" VARCHAR(200) NOT NULL,
    "revisadoPorId" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "CoverageLean_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CoverageLean_articleSourceId_key" ON "CoverageLean"("articleSourceId");

-- CreateIndex
CREATE INDEX "CoverageLean_articleId_idx" ON "CoverageLean"("articleId");

-- AddForeignKey
ALTER TABLE "CoverageLean" ADD CONSTRAINT "CoverageLean_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoverageLean" ADD CONSTRAINT "CoverageLean_articleSourceId_fkey" FOREIGN KEY ("articleSourceId") REFERENCES "ArticleSource"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoverageLean" ADD CONSTRAINT "CoverageLean_revisadoPorId_fkey" FOREIGN KEY ("revisadoPorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tag" ADD CONSTRAINT "Tag_fotoId_fkey" FOREIGN KEY ("fotoId") REFERENCES "Media"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- La lectura de Vertex (10.4): impacto de 1 a 5.
ALTER TABLE "Article" ADD CONSTRAINT "Article_impactoTabasco_rango" CHECK ("impactoTabasco" IS NULL OR "impactoTabasco" BETWEEN 1 AND 5);
ALTER TABLE "Article" ADD CONSTRAINT "Article_impactoNacional_rango" CHECK ("impactoNacional" IS NULL OR "impactoNacional" BETWEEN 1 AND 5);
