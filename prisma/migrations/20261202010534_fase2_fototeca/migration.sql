-- AlterTable
ALTER TABLE "Media" ADD COLUMN     "autor" VARCHAR(160),
ADD COLUMN     "descripcionIptc" VARCHAR(600),
ADD COLUMN     "fechaCaptura" TIMESTAMPTZ(3),
ADD COLUMN     "puntoFocal" JSONB NOT NULL DEFAULT '{"x":0.5,"y":0.5}',
ADD COLUMN     "recortes" JSONB NOT NULL DEFAULT '{}';

-- CreateTable
CREATE TABLE "_EtiquetasMedia" (
    "A" UUID NOT NULL,
    "B" UUID NOT NULL,

    CONSTRAINT "_EtiquetasMedia_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "_EtiquetasMedia_B_index" ON "_EtiquetasMedia"("B");

-- AddForeignKey
ALTER TABLE "_EtiquetasMedia" ADD CONSTRAINT "_EtiquetasMedia_A_fkey" FOREIGN KEY ("A") REFERENCES "Media"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_EtiquetasMedia" ADD CONSTRAINT "_EtiquetasMedia_B_fkey" FOREIGN KEY ("B") REFERENCES "Tag"("id") ON DELETE CASCADE ON UPDATE CASCADE;
