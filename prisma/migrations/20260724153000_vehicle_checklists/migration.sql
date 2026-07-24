CREATE TABLE "checklists" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "placa" TEXT NOT NULL,
    "usuario" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'em_andamento',
    "veiculo_json" TEXT NOT NULL,
    "consulta_json" TEXT NOT NULL,
    "odometro" INTEGER,
    "observacoes" TEXT,
    "criado_em" TEXT NOT NULL,
    "atualizado_em" TEXT NOT NULL,
    "concluido_em" TEXT
);

CREATE INDEX "idx_checklists_usuario_atualizado"
ON "checklists"("usuario", "atualizado_em");
CREATE INDEX "idx_checklists_placa_atualizado"
ON "checklists"("placa", "atualizado_em");

CREATE TABLE "checklist_itens" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "checklist_id" TEXT NOT NULL,
    "secao" TEXT NOT NULL,
    "chave" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "orientacao" TEXT,
    "referencia" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pendente',
    "observacao" TEXT,
    "origem" TEXT NOT NULL DEFAULT 'padrao',
    "ordem" INTEGER NOT NULL,
    "atualizado_em" TEXT NOT NULL,
    CONSTRAINT "checklist_itens_checklist_id_fkey"
      FOREIGN KEY ("checklist_id") REFERENCES "checklists"("id")
      ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "uq_checklist_itens_chave"
ON "checklist_itens"("checklist_id", "chave");
CREATE INDEX "idx_checklist_itens_ordem"
ON "checklist_itens"("checklist_id", "secao", "ordem");
