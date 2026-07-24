CREATE TABLE "ordens_servico" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "checklist_id" TEXT NOT NULL,
    "usuario" TEXT NOT NULL,
    "placa" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'rascunho',
    "veiculo_json" TEXT NOT NULL,
    "cliente_nome" TEXT,
    "cliente_telefone" TEXT,
    "cliente_documento" TEXT,
    "odometro" INTEGER,
    "relato_cliente" TEXT,
    "observacoes_internas" TEXT,
    "desconto_centavos" INTEGER NOT NULL DEFAULT 0,
    "criado_em" TEXT NOT NULL,
    "atualizado_em" TEXT NOT NULL,
    "aprovado_em" TEXT,
    "iniciado_em" TEXT,
    "concluido_em" TEXT,
    CONSTRAINT "ordens_servico_checklist_id_fkey"
      FOREIGN KEY ("checklist_id") REFERENCES "checklists"("id")
      ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "ordens_servico_checklist_id_key"
ON "ordens_servico"("checklist_id");
CREATE INDEX "idx_ordens_servico_usuario_atualizado"
ON "ordens_servico"("usuario", "atualizado_em");
CREATE INDEX "idx_ordens_servico_placa_atualizado"
ON "ordens_servico"("placa", "atualizado_em");
CREATE INDEX "idx_ordens_servico_status_atualizado"
ON "ordens_servico"("status", "atualizado_em");

CREATE TABLE "ordem_servico_itens" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ordem_servico_id" INTEGER NOT NULL,
    "tipo" TEXT NOT NULL,
    "descricao" TEXT NOT NULL,
    "quantidade" REAL NOT NULL DEFAULT 1,
    "valor_centavos" INTEGER NOT NULL DEFAULT 0,
    "origem_checklist" TEXT,
    "ordem" INTEGER NOT NULL,
    "criado_em" TEXT NOT NULL,
    "atualizado_em" TEXT NOT NULL,
    CONSTRAINT "ordem_servico_itens_ordem_servico_id_fkey"
      FOREIGN KEY ("ordem_servico_id") REFERENCES "ordens_servico"("id")
      ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "idx_ordem_servico_itens_ordem"
ON "ordem_servico_itens"("ordem_servico_id", "ordem");
