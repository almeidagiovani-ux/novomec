ALTER TABLE "ordens_servico" ADD COLUMN "recusado_em" TEXT;
ALTER TABLE "ordens_servico" ADD COLUMN "decisao_cliente_em" TEXT;

ALTER TABLE "ordem_servico_itens" ADD COLUMN "decisao_cliente" TEXT;
ALTER TABLE "ordem_servico_itens" ADD COLUMN "decidido_em" TEXT;
