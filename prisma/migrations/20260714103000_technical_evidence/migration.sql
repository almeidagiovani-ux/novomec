-- CreateTable
CREATE TABLE "fontes_tecnicas" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "fabricante" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "dominio" TEXT NOT NULL,
    "oficial" INTEGER NOT NULL DEFAULT 0,
    "versao" TEXT,
    "publicado_em" TEXT,
    "consultado_em" TEXT NOT NULL,
    "hash_documento" TEXT,
    "arquivo_local" TEXT,
    "ativo" INTEGER NOT NULL DEFAULT 1
);

-- CreateTable
CREATE TABLE "evidencias_tecnicas" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "fonte_id" TEXT NOT NULL,
    "categoria" TEXT NOT NULL,
    "marca" TEXT NOT NULL,
    "modelo" TEXT NOT NULL,
    "motor" TEXT,
    "ano_inicio" INTEGER,
    "ano_fim" INTEGER,
    "viscosidade_referencia" TEXT,
    "viscosidades_alternativas" TEXT,
    "capacidade_com_filtro" REAL,
    "capacidade_sem_filtro" REAL,
    "certificacao" TEXT,
    "pagina_inicio" INTEGER,
    "pagina_fim" INTEGER,
    "resumo" TEXT,
    "observacao_aplicabilidade" TEXT,
    "status" TEXT NOT NULL DEFAULT 'candidata',
    "revisado_em" TEXT,
    "revisado_por" TEXT,
    CONSTRAINT "evidencias_tecnicas_fonte_id_fkey" FOREIGN KEY ("fonte_id") REFERENCES "fontes_tecnicas" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "pesquisas_tecnicas" (
    "chave" TEXT NOT NULL PRIMARY KEY,
    "categoria" TEXT NOT NULL,
    "marca" TEXT NOT NULL,
    "modelo" TEXT NOT NULL,
    "ano" INTEGER,
    "motor" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pendente',
    "motivo" TEXT,
    "tentativas" INTEGER NOT NULL DEFAULT 1,
    "solicitado_em" TEXT NOT NULL,
    "atualizado_em" TEXT NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "fontes_tecnicas_url_key" ON "fontes_tecnicas"("url");
CREATE INDEX "idx_fontes_tecnicas_fabricante" ON "fontes_tecnicas"("fabricante", "ativo");
CREATE INDEX "idx_evidencias_busca" ON "evidencias_tecnicas"("categoria", "marca", "modelo");
CREATE INDEX "idx_evidencias_status" ON "evidencias_tecnicas"("status");
CREATE INDEX "idx_pesquisas_status" ON "pesquisas_tecnicas"("status", "categoria");

