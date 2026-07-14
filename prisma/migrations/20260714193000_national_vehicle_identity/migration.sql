CREATE TABLE "fontes_identidade_veicular" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "titulo" TEXT NOT NULL,
    "arquivo_local" TEXT NOT NULL,
    "hash_documento" TEXT NOT NULL,
    "tamanho_bytes" BIGINT NOT NULL,
    "modificado_em" TEXT NOT NULL,
    "publicado_em" TEXT,
    "importado_em" TEXT NOT NULL,
    "linhas_processadas" BIGINT NOT NULL DEFAULT 0,
    "ativo" INTEGER NOT NULL DEFAULT 1
);

CREATE UNIQUE INDEX "fontes_identidade_veicular_arquivo_local_key"
ON "fontes_identidade_veicular"("arquivo_local");
CREATE UNIQUE INDEX "fontes_identidade_veicular_hash_documento_key"
ON "fontes_identidade_veicular"("hash_documento");
CREATE INDEX "idx_fontes_identidade_veicular_ativo"
ON "fontes_identidade_veicular"("ativo", "publicado_em");

CREATE TABLE "frota_nacional_veiculos" (
    "fonte_id" TEXT NOT NULL,
    "marca_modelo" TEXT NOT NULL,
    "marca" TEXT,
    "modelo" TEXT,
    "marca_modelo_normalizado" TEXT NOT NULL,
    "ano_fabricacao" INTEGER NOT NULL,
    "quantidade" BIGINT NOT NULL,
    PRIMARY KEY ("fonte_id", "marca_modelo_normalizado", "ano_fabricacao"),
    CONSTRAINT "frota_nacional_veiculos_fonte_id_fkey"
      FOREIGN KEY ("fonte_id") REFERENCES "fontes_identidade_veicular"("id")
      ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "idx_frota_nacional_identidade_ano"
ON "frota_nacional_veiculos"("marca_modelo_normalizado", "ano_fabricacao");
CREATE INDEX "idx_frota_nacional_marca_modelo_ano"
ON "frota_nacional_veiculos"("marca", "modelo", "ano_fabricacao");
