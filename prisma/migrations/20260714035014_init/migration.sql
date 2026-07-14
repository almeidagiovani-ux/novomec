-- CreateTable
CREATE TABLE "aplicacoes" (
    "CodigoAplicacao" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "DescricaoFabricante" TEXT,
    "DescricaoAplicacao" TEXT,
    "Versao" TEXT,
    "Motor" TEXT,
    "AnoInicial" TEXT,
    "AnoFinal" TEXT,
    "Combustivel" TEXT,
    "FiltroArCabine" TEXT,
    "LocalArCabine" TEXT,
    "FiltroAr1" TEXT,
    "FiltroLub1" TEXT,
    "FiltroComb1" TEXT,
    "FiltroComb2" TEXT,
    "FiltroTransmissao" TEXT,
    "FiltroCambioAuto" TEXT,
    "search_text" TEXT,
    "ComplementoAplicacao3_1" TEXT,
    "ComplementoAplicacao3_2" TEXT,
    "ComplementoAplicacao3_3" TEXT,
    "ComplementoAplicacao3_4" TEXT,
    "ComplementoAplicacao3_5" TEXT,
    "ComplementoAplicacao3_6" TEXT,
    "ComplementoAplicacao3_7" TEXT,
    "ComplementoAplicacao3_8" TEXT,
    "ComplementoAplicacao3_9" TEXT,
    "ComplementoAplicacao3_10" TEXT,
    "ComplementoAplicacao3_11" TEXT,
    "ComplementoAplicacao3_12" TEXT,
    "ComplementoAplicacao3_13" TEXT,
    "ComplementoAplicacao3_14" TEXT,
    "ComplementoAplicacao3_15" TEXT,
    "ComplementoAplicacao3_16" TEXT,
    "ComplementoAplicacao3_17" TEXT,
    "ComplementoAplicacao3_18" TEXT,
    "ComplementoAplicacao3_19" TEXT,
    "ComplementoAplicacao3_20" TEXT,
    "ComplementoAplicacao3_21" TEXT,
    "ComplementoAplicacao3_22" TEXT,
    "ComplementoAplicacao3_23" TEXT,
    "ComplementoAplicacao3_24" TEXT,
    "ComplementoAplicacao3_25" TEXT,
    "ComplementoAplicacao3_26" TEXT,
    "ComplementoAplicacao3_27" TEXT,
    "ComplementoAplicacao3_28" TEXT,
    "ComplementoAplicacao3_29" TEXT,
    "ComplementoAplicacao3_30" TEXT,
    "ComplementoAplicacao3_31" TEXT,
    "ComplementoAplicacao3_32" TEXT,
    "ComplementoAplicacao3_33" TEXT,
    "ComplementoAplicacao3_34" TEXT,
    "ComplementoAplicacao3_35" TEXT,
    "ComplementoAplicacao3_36" TEXT,
    "ComplementoAplicacao3_37" TEXT,
    "ComplementoAplicacao3_38" TEXT,
    "ComplementoAplicacao3_39" TEXT,
    "ComplementoAplicacao3_40" TEXT,
    "ComplementoAplicacao3_41" TEXT,
    "ComplementoAplicacao3_42" TEXT,
    "ComplementoAplicacao3_43" TEXT,
    "ComplementoAplicacao3_44" TEXT,
    "ComplementoAplicacao3_45" TEXT,
    "ComplementoAplicacao3_46" TEXT,
    "ComplementoAplicacao3_47" TEXT,
    "ComplementoAplicacao3_48" TEXT,
    "ComplementoAplicacao3_49" TEXT,
    "ComplementoAplicacao3_50" TEXT
);

-- CreateTable
CREATE TABLE "brand_aliases" (
    "alias" TEXT NOT NULL PRIMARY KEY,
    "fabricante" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "cross_references" (
    "codigo_original" TEXT NOT NULL,
    "marca" TEXT NOT NULL,
    "codigo_marca" TEXT NOT NULL,
    "consultado_em" TEXT DEFAULT (datetime('now','localtime')),

    PRIMARY KEY ("codigo_original", "marca", "codigo_marca")
);

-- CreateTable
CREATE TABLE "oleo_capacidade" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "marca" TEXT NOT NULL,
    "modelo" TEXT NOT NULL,
    "motor" TEXT,
    "ano_inicio" INTEGER,
    "ano_fim" INTEGER,
    "capacidade_litros" REAL NOT NULL,
    "fonte" TEXT,
    "verificado" INTEGER DEFAULT 1,
    "viscosidade" TEXT,
    "certificacao" TEXT,
    "tipo_veiculo" TEXT DEFAULT 'leve'
);

-- CreateTable
CREATE TABLE "oleo_specs" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "veiculo_marca" TEXT NOT NULL,
    "veiculo_modelo" TEXT,
    "veiculo_motor" TEXT,
    "veiculo_ano_inicio" INTEGER,
    "veiculo_ano_fim" INTEGER,
    "viscosidade" TEXT,
    "capacidade_litros" REAL,
    "certificacao" TEXT,
    "fonte" TEXT DEFAULT 'manual',
    "verificado" INTEGER DEFAULT 0
);

-- CreateTable
CREATE TABLE "veiculos_cache" (
    "placa" TEXT NOT NULL PRIMARY KEY,
    "marca" TEXT,
    "modelo" TEXT,
    "ano_modelo" INTEGER,
    "ano_fabricacao" INTEGER,
    "cor" TEXT,
    "chassi" TEXT,
    "codigo_fipe" TEXT,
    "valor_fipe" TEXT,
    "mes_referencia" TEXT,
    "filtro_encontrado" INTEGER DEFAULT 0,
    "codigo_filtro_oleo" TEXT,
    "codigo_filtro_ar" TEXT,
    "codigo_filtro_combustivel" TEXT,
    "codigo_filtro_cabine" TEXT,
    "dados_brutos" TEXT,
    "consultado_em" TEXT DEFAULT (datetime('now','localtime')),
    "atualizado_em" TEXT DEFAULT (datetime('now','localtime')),
    "dados_ia" TEXT,
    "motor" TEXT
);

-- CreateTable
CREATE TABLE "veiculos_filtros" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "marca" TEXT NOT NULL,
    "modelo" TEXT NOT NULL,
    "ano_inicio" INTEGER,
    "ano_fim" INTEGER,
    "motor" TEXT,
    "codigo_filtro_oleo" TEXT,
    "codigo_filtro_ar" TEXT,
    "codigo_filtro_combustivel" TEXT,
    "codigo_filtro_cabine" TEXT,
    "codigo_filtro_oleo_cambio" TEXT,
    "observacao" TEXT,
    "fonte" TEXT DEFAULT 'manual',
    "atualizado_em" TEXT DEFAULT (datetime('now','localtime'))
);

-- CreateTable
CREATE TABLE "produtos" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "codigo" TEXT,
    "tipo" TEXT,
    "imagem" TEXT,
    "dimensoes" TEXT,
    "descricao_es" TEXT,
    "descricao_en" TEXT,
    "ean" TEXT
);

-- CreateIndex
CREATE INDEX "idx_search" ON "aplicacoes"("search_text");

-- CreateIndex
CREATE UNIQUE INDEX "uq_oleo_capacidade_veiculo" ON "oleo_capacidade"("marca", "modelo", "motor", "ano_inicio");

-- CreateIndex
CREATE UNIQUE INDEX "uq_oleo_specs_veiculo" ON "oleo_specs"("veiculo_marca", "veiculo_modelo", "veiculo_motor", "veiculo_ano_inicio");

-- CreateIndex
CREATE UNIQUE INDEX "uq_veiculos_filtros_aplicacao" ON "veiculos_filtros"("marca", "modelo", "ano_inicio", "ano_fim", "motor");

-- CreateIndex
CREATE UNIQUE INDEX "produtos_codigo_key" ON "produtos"("codigo");
