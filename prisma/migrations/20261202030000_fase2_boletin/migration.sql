-- Boletín con doble confirmación (16.2) y "Seguir tema" (10.1).
ALTER TABLE "Subscriber" ADD COLUMN "tokenConfirmacion" TEXT,
ADD COLUMN "confirmacionVence" TIMESTAMPTZ(3),
ADD COLUMN "confirmadoEn" TIMESTAMPTZ(3),
ADD COLUMN "temas" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "ultimoEnvio" TIMESTAMPTZ(3);

CREATE UNIQUE INDEX "Subscriber_tokenConfirmacion_key" ON "Subscriber"("tokenConfirmacion");
