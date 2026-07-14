CREATE TABLE "fontes_catalogo_filtros" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "fabricante" TEXT,
    "titulo" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "arquivo_local" TEXT NOT NULL,
    "hash_documento" TEXT NOT NULL,
    "total_paginas" INTEGER NOT NULL,
    "paginas_com_texto" INTEGER NOT NULL DEFAULT 0,
    "paginas_com_ocr" INTEGER NOT NULL DEFAULT 0,
    "status_extracao" TEXT NOT NULL DEFAULT 'catalogada',
    "importado_em" TEXT NOT NULL,
    "ativo" INTEGER NOT NULL DEFAULT 1
);

CREATE UNIQUE INDEX "fontes_catalogo_filtros_arquivo_local_key"
ON "fontes_catalogo_filtros"("arquivo_local");
CREATE INDEX "idx_fontes_catalogo_filtros_fabricante"
ON "fontes_catalogo_filtros"("fabricante", "ativo");
CREATE INDEX "idx_fontes_catalogo_filtros_hash"
ON "fontes_catalogo_filtros"("hash_documento");

CREATE TABLE "paginas_catalogo_filtros" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "fonte_id" TEXT NOT NULL,
    "pagina" INTEGER NOT NULL,
    "texto" TEXT,
    "metodo" TEXT NOT NULL,
    "qualidade" REAL,
    "hash_texto" TEXT,
    CONSTRAINT "paginas_catalogo_filtros_fonte_id_fkey"
      FOREIGN KEY ("fonte_id") REFERENCES "fontes_catalogo_filtros" ("id")
      ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "uq_paginas_catalogo_filtros_fonte_pagina"
ON "paginas_catalogo_filtros"("fonte_id", "pagina");
CREATE INDEX "idx_paginas_catalogo_filtros_metodo"
ON "paginas_catalogo_filtros"("fonte_id", "metodo");

CREATE TABLE "aplicacoes_catalogo_filtros" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "fonte_id" TEXT NOT NULL,
    "pagina" INTEGER NOT NULL,
    "categoria" TEXT NOT NULL,
    "marca_filtro" TEXT NOT NULL,
    "codigo_filtro" TEXT NOT NULL,
    "marca_veiculo" TEXT,
    "aplicacao" TEXT NOT NULL,
    "motor" TEXT,
    "ano_inicio" INTEGER,
    "ano_fim" INTEGER,
    "codigo_oem" TEXT,
    "metodo" TEXT NOT NULL,
    "confianca" TEXT NOT NULL,
    CONSTRAINT "aplicacoes_catalogo_filtros_fonte_id_fkey"
      FOREIGN KEY ("fonte_id") REFERENCES "fontes_catalogo_filtros" ("id")
      ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "idx_aplicacoes_catalogo_filtros_codigo"
ON "aplicacoes_catalogo_filtros"("codigo_filtro", "categoria");
CREATE INDEX "idx_aplicacoes_catalogo_filtros_veiculo"
ON "aplicacoes_catalogo_filtros"("marca_veiculo", "aplicacao");
CREATE INDEX "idx_aplicacoes_catalogo_filtros_fonte_pagina"
ON "aplicacoes_catalogo_filtros"("fonte_id", "pagina");

CREATE TABLE "correspondencias_catalogo_filtros" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "fonte_id" TEXT NOT NULL,
    "pagina" INTEGER NOT NULL,
    "categoria" TEXT NOT NULL,
    "marca_origem" TEXT NOT NULL,
    "codigo_origem" TEXT NOT NULL,
    "marca_destino" TEXT NOT NULL,
    "codigo_destino" TEXT NOT NULL,
    "metodo" TEXT NOT NULL,
    "confianca" TEXT NOT NULL,
    CONSTRAINT "correspondencias_catalogo_filtros_fonte_id_fkey"
      FOREIGN KEY ("fonte_id") REFERENCES "fontes_catalogo_filtros" ("id")
      ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "uq_correspondencias_catalogo_filtros"
ON "correspondencias_catalogo_filtros"(
  "fonte_id", "pagina", "marca_origem", "codigo_origem", "marca_destino", "codigo_destino"
);
CREATE INDEX "idx_correspondencias_catalogo_filtros_origem"
ON "correspondencias_catalogo_filtros"("codigo_origem", "categoria");
CREATE INDEX "idx_correspondencias_catalogo_filtros_destino"
ON "correspondencias_catalogo_filtros"("codigo_destino", "categoria");
