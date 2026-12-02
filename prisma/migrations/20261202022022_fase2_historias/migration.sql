-- CreateEnum
CREATE TYPE "TipoTarjetaHistoria" AS ENUM ('NOTA', 'ESENCIAL');

-- CreateTable
CREATE TABLE "Story" (
    "id" UUID NOT NULL,
    "fecha" DATE NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Story_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoryCard" (
    "id" UUID NOT NULL,
    "storyId" UUID NOT NULL,
    "tipo" "TipoTarjetaHistoria" NOT NULL DEFAULT 'NOTA',
    "articleId" UUID,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "caducaEn" TIMESTAMPTZ(3) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "StoryCard_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Story_fecha_key" ON "Story"("fecha");

-- CreateIndex
CREATE INDEX "StoryCard_caducaEn_idx" ON "StoryCard"("caducaEn");

-- CreateIndex
CREATE UNIQUE INDEX "StoryCard_storyId_articleId_key" ON "StoryCard"("storyId", "articleId");

-- AddForeignKey
ALTER TABLE "StoryCard" ADD CONSTRAINT "StoryCard_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "Story"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoryCard" ADD CONSTRAINT "StoryCard_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article"("id") ON DELETE CASCADE ON UPDATE CASCADE;
