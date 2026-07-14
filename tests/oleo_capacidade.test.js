const test = require('node:test');
const assert = require('node:assert');
const { openOrCreate } = require('../src/database');
const oleo = require('../src/oleocapacidade');

const { db: dbV } = openOrCreate('veiculos.db');
oleo.carregarCapacidades(dbV); // idempotente

// Golden dataset: capacidades VERIFICADAS do fabricante (GT Oil mar/2024)
// Conferido contra o PDF por extracao automatica reproduzivel (oleo/extrair_capacidades_gt.py).
test('oleo_capacidade: TOYOTA COROLLA 2023 = 4.2L', () => {
  const r = oleo.consultarCapacidade(dbV, 'TOYOTA', 'COROLLA', 2023, '2.0');
  assert.ok(r);
  assert.strictEqual(r.capacidade_litros, 4.2);
  assert.strictEqual(r.verificado, true);
});

test('oleo_capacidade: FORD RANGER 2021 (3.2) = 9.8L', () => {
  const r = oleo.consultarCapacidade(dbV, 'FORD', 'RANGER', 2021, '3.2');
  assert.ok(r);
  assert.strictEqual(r.capacidade_litros, 9.8);
});

test('oleo_capacidade: CHEVROLET CAMARO 2018 (6.2) = 9.5L', () => {
  const r = oleo.consultarCapacidade(dbV, 'CHEVROLET', 'CAMARO', 2018, '6.2');
  assert.ok(r);
  assert.strictEqual(r.capacidade_litros, 9.5);
});

test('oleo_capacidade: MERCEDES-BENZ (variacao de marca) SL 350 2013 = 6.5L', () => {
  const r = oleo.consultarCapacidade(dbV, 'MERCEDES-BENZ', 'SL 350', 2013, '3.5');
  assert.ok(r, 'deve casar MERCEDES-BENZ com MERCEDES do catalogo');
  assert.strictEqual(r.capacidade_litros, 6.5);
});

test('oleo_capacidade: KIA MOTORS (variacao de marca) PICANTO = 3.0L', () => {
  const r = oleo.consultarCapacidade(dbV, 'KIA MOTORS', 'PICANTO', 2016, '');
  assert.ok(r);
  assert.strictEqual(r.capacidade_litros, 3.0);
});

test('oleo_capacidade: veiculo ausente (VW GOL) = null', () => {
  assert.strictEqual(oleo.consultarCapacidade(dbV, 'VW', 'GOL', 2020, ''), null);
});

// Maxon Oil (tabela lubrificacao digital): fonte verificada de VISCOSIDADE + capacidade.
// Conferido contra o PDF por extracao automatica reproduzivel (oleo/_maxon_parse.py).
test('oleo_capacidade: Maxon FIAT ARGO 1.0 (s/overlap GT) = 2.4L + viscosidade 0W20', () => {
  const r = oleo.consultarCapacidade(dbV, 'FIAT', 'ARGO', 2019, '1.0');
  assert.ok(r, 'FIAT ARGO deve existir na base Maxon');
  assert.strictEqual(r.capacidade_litros, 2.4);
  assert.strictEqual(r.viscosidade, '0W20');
  assert.strictEqual(r.verificado, true);
});

// Carro presente em AMBAS as fontes (GT Oil = capacidade; Maxon = viscosidade):
// o merge deve devolver capacidade (GT, ano exato) + viscosidade verificada (Maxon),
// sem depender de API.
test('oleo_capacidade: AUDI A1 (GT+Maxon) devolve capacidade E viscosidade', () => {
  const r = oleo.consultarCapacidade(dbV, 'AUDI', 'A1', 2020, '1.4');
  assert.ok(r, 'AUDI A1 deve existir');
  assert.ok(r.capacidade_litros > 0, 'capacidade presente (GT ou Maxon)');
  assert.strictEqual(r.viscosidade, '5W40', 'viscosidade vem da Maxon mesmo havendo linha GT sem viscosidade');
  assert.strictEqual(r.verificado, true);
});

test('oleo_capacidade: Maxon adiciona ~660 modelos com viscosidade verificada', () => {
  const todos = dbV.prepare('SELECT COUNT(*) AS n, SUM(viscosidade IS NOT NULL) AS c FROM oleo_capacidade').get();
  assert.ok(todos.n >= 1400, 'GT Oil + Maxon devem totalizar >1400 linhas');
  assert.ok(todos.c >= 650, '>=650 linhas com viscosidade verificada (Maxon)');
});
