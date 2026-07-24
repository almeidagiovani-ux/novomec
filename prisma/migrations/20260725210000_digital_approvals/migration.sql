ALTER TABLE "ordens_servico" ADD COLUMN "cliente_email" TEXT;
ALTER TABLE "ordens_servico" ADD COLUMN "orcamento_token_hash" TEXT;
ALTER TABLE "ordens_servico" ADD COLUMN "orcamento_expira_em" TEXT;
ALTER TABLE "ordens_servico" ADD COLUMN "orcamento_enviado_em" TEXT;
ALTER TABLE "ordens_servico" ADD COLUMN "whatsapp_message_id" TEXT;
ALTER TABLE "ordens_servico" ADD COLUMN "aprovacao_ip" TEXT;
ALTER TABLE "ordens_servico" ADD COLUMN "aprovacao_user_agent" TEXT;
ALTER TABLE "ordens_servico" ADD COLUMN "aprovacao_snapshot_hash" TEXT;

CREATE UNIQUE INDEX "ordens_servico_orcamento_token_hash_key"
ON "ordens_servico"("orcamento_token_hash");
