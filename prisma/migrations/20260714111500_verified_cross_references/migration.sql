ALTER TABLE "cross_references" ADD COLUMN "categoria" TEXT;
ALTER TABLE "cross_references" ADD COLUMN "fonte" TEXT;
ALTER TABLE "cross_references" ADD COLUMN "verificado" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "cross_references" ADD COLUMN "revisado_em" TEXT;

CREATE INDEX "idx_cross_refs_verified_category"
ON "cross_references"("codigo_original", "categoria", "verificado");
