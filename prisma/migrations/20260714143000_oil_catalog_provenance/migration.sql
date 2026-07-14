-- CreateTable
CREATE TABLE "fontes_lubrificacao" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nome" TEXT NOT NULL,
    "fabricante" TEXT,
    "titulo" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "autoridade" TEXT NOT NULL,
    "escopo" TEXT,
    "origem_url" TEXT,
    "dominio" TEXT,
    "arquivo_local" TEXT,
    "hash_documento" TEXT,
    "versao" TEXT,
    "publicado_em" TEXT,
    "consultado_em" TEXT NOT NULL,
    "paginas" INTEGER,
    "status_extracao" TEXT NOT NULL DEFAULT 'catalogada',
    "ativo" INTEGER NOT NULL DEFAULT 1
);

-- CreateTable
CREATE TABLE "recomendacoes_lubrificacao" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "chave" TEXT NOT NULL,
    "fonte_id" TEXT NOT NULL,
    "marca" TEXT NOT NULL,
    "modelo" TEXT NOT NULL,
    "motor" TEXT,
    "ano_inicio" INTEGER,
    "ano_fim" INTEGER,
    "viscosidade" TEXT,
    "capacidade_litros" REAL,
    "capacidade_contexto" TEXT,
    "certificacao" TEXT,
    "produto" TEXT,
    "codigos_produto" TEXT,
    "tipo_veiculo" TEXT NOT NULL DEFAULT 'leve',
    "pagina" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'extraida',
    "dados_brutos" TEXT,
    "importado_em" TEXT NOT NULL,
    CONSTRAINT "recomendacoes_lubrificacao_fonte_id_fkey" FOREIGN KEY ("fonte_id") REFERENCES "fontes_lubrificacao" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "consultas_lubrificante_api" (
    "chave" TEXT NOT NULL PRIMARY KEY,
    "provedor" TEXT NOT NULL,
    "marca" TEXT NOT NULL,
    "modelo" TEXT NOT NULL,
    "ano" INTEGER,
    "motor" TEXT,
    "veiculo_externo_id" TEXT,
    "correspondencia" TEXT,
    "status" TEXT NOT NULL,
    "resposta_json" TEXT,
    "erro" TEXT,
    "consultado_em" TEXT NOT NULL,
    "expira_em" TEXT NOT NULL
);

-- CreateIndex
CREATE INDEX "idx_fontes_lubrificacao_tipo" ON "fontes_lubrificacao"("tipo", "ativo");
CREATE INDEX "idx_fontes_lubrificacao_hash" ON "fontes_lubrificacao"("hash_documento");
CREATE UNIQUE INDEX "recomendacoes_lubrificacao_chave_key" ON "recomendacoes_lubrificacao"("chave");
CREATE INDEX "idx_recomendacoes_lubrificacao_busca" ON "recomendacoes_lubrificacao"("marca", "modelo", "ano_inicio", "ano_fim");
CREATE INDEX "idx_recomendacoes_lubrificacao_fonte" ON "recomendacoes_lubrificacao"("fonte_id", "status");
CREATE INDEX "idx_consultas_lubrificante_api_cache" ON "consultas_lubrificante_api"("provedor", "status", "expira_em");
