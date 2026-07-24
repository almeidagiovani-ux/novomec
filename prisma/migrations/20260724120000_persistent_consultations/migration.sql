ALTER TABLE "veiculos_cache" ADD COLUMN "resultado_json" TEXT;
ALTER TABLE "veiculos_cache" ADD COLUMN "resultado_qualidade" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "veiculos_cache" ADD COLUMN "resultado_versao" TEXT;
ALTER TABLE "veiculos_cache" ADD COLUMN "ultimo_acesso_em" TEXT;
ALTER TABLE "veiculos_cache" ADD COLUMN "total_consultas" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "consultas_placa" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "placa" TEXT NOT NULL,
    "usuario" TEXT,
    "status" TEXT NOT NULL,
    "fonte" TEXT,
    "resultado_json" TEXT,
    "erro" TEXT,
    "consultado_em" TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE INDEX "idx_consultas_placa_historico"
ON "consultas_placa"("placa", "consultado_em");
