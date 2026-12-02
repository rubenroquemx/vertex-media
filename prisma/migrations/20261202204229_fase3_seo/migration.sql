-- AlterTable
ALTER TABLE "Article" ADD COLUMN     "palabraClave" VARCHAR(120),
ADD COLUMN     "palabrasSecundarias" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "seoDescripcion" VARCHAR(320),
ADD COLUMN     "seoTitulo" VARCHAR(120),
ADD COLUMN     "socialDescripcion" VARCHAR(400),
ADD COLUMN     "socialTitulo" VARCHAR(200);
