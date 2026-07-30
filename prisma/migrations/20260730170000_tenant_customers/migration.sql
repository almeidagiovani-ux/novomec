CREATE TABLE "clientes" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "nome" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "telefone" TEXT NOT NULL,
  "telefone_normalizado" TEXT NOT NULL,
  "documento" TEXT NOT NULL,
  "documento_normalizado" TEXT NOT NULL,
  "criado_em" TEXT NOT NULL,
  "atualizado_em" TEXT NOT NULL,
  "ultima_ordem_em" TEXT NOT NULL
);

CREATE UNIQUE INDEX "clientes_documento_normalizado_key"
  ON "clientes"("documento_normalizado");
CREATE INDEX "idx_clientes_nome" ON "clientes"("nome");
CREATE INDEX "idx_clientes_telefone" ON "clientes"("telefone_normalizado");
CREATE INDEX "idx_clientes_ultima_ordem" ON "clientes"("ultima_ordem_em");

ALTER TABLE "ordens_servico" ADD COLUMN "cliente_id" TEXT;

INSERT OR IGNORE INTO "clientes" (
  "id",
  "nome",
  "email",
  "telefone",
  "telefone_normalizado",
  "documento",
  "documento_normalizado",
  "criado_em",
  "atualizado_em",
  "ultima_ordem_em"
)
SELECT
  lower(hex(randomblob(16))),
  "cliente_nome",
  lower("cliente_email"),
  "cliente_telefone",
  replace(replace(replace(replace(replace("cliente_telefone", '(', ''), ')', ''), ' ', ''), '-', ''), '+', ''),
  "cliente_documento",
  replace(replace(replace(replace("cliente_documento", '.', ''), '-', ''), '/', ''), ' ', ''),
  min("criado_em"),
  max("atualizado_em"),
  max("atualizado_em")
FROM "ordens_servico"
WHERE
  "cliente_nome" IS NOT NULL AND
  "cliente_email" IS NOT NULL AND
  "cliente_telefone" IS NOT NULL AND
  "cliente_documento" IS NOT NULL
GROUP BY replace(replace(replace(replace("cliente_documento", '.', ''), '-', ''), '/', ''), ' ', '');

UPDATE "ordens_servico"
SET "cliente_id" = (
  SELECT "clientes"."id"
  FROM "clientes"
  WHERE "clientes"."documento_normalizado" =
    replace(replace(replace(replace("ordens_servico"."cliente_documento", '.', ''), '-', ''), '/', ''), ' ', '')
)
WHERE "cliente_documento" IS NOT NULL;
