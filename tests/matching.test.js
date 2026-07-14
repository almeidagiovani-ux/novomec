const test = require('node:test');
const assert = require('node:assert');
const { openOrCreate } = require('../src/database');
const m = require('../src/matching');

const { db: dbV } = openOrCreate('veiculos.db');

test('normalize: case + acentos + especiais', () => {
  assert.strictEqual(m.normalize('FiAt/Pálio Fire!'), 'FIAT/PALIO FIRE');
  assert.strictEqual(m.normalize('  GM/Ônix Plus  '), 'GM/ONIX PLUS');
  assert.strictEqual(m.normalize(''), '');
});

test('scoreSimilaridade: exato = 1.0, contido >= 0.9', () => {
  assert.strictEqual(m.scoreSimilaridade('GOL', 'GOL'), 1.0);
  assert.ok(m.scoreSimilaridade('GOL 1.0', 'GOL') >= 0.9);
  assert.ok(m.scoreSimilaridade('GOL', 'GOL 1.0') >= 0.9);
});

test('buscarFiltro (base aprendida): GOL 2013 -> PSL560', () => {
  const r = m.buscarFiltro(dbV, 'VOLKSWAGEN', 'VWGOL10GIV', 2013);
  assert.ok(r, 'deve achar Gol');
  assert.strictEqual(r.modelo, 'VWGOL10GIV');
  assert.strictEqual(r.codigo_filtro_oleo, 'PSL560');
});

test('buscarFiltro: CrossFox 2015', () => {
  const r = m.buscarFiltro(dbV, 'VOLKSWAGEN', 'VWCROSSFOXGII', 2015);
  assert.ok(r);
  assert.strictEqual(r.codigo_filtro_oleo, 'PSL560');
});

test('buscarFiltro: Corsa (GENERAL MOTORS) 2000', () => {
  const r = m.buscarFiltro(dbV, 'GENERAL MOTORS', 'CORSAWIND', 2000);
  assert.ok(r);
  assert.strictEqual(r.codigo_filtro_oleo, 'PSL619');
});

test('buscarFiltro: Fit (HONDA) 2005', () => {
  const r = m.buscarFiltro(dbV, 'HONDA', 'HONDAFITLXL', 2005);
  assert.ok(r);
  assert.strictEqual(r.codigo_filtro_ar, 'ARL1031');
});

test('buscarFiltro: case-insensitive (volkswagen/vwgol10giv)', () => {
  const r = m.buscarFiltro(dbV, 'volkswagen', 'vwgol10giv', 2013);
  assert.ok(r, 'deve achar mesmo em minusculas');
  assert.strictEqual(r.modelo, 'VWGOL10GIV');
});

test('buscarFiltro: ano fora da faixa -> null', () => {
  const r = m.buscarFiltro(dbV, 'VOLKSWAGEN', 'VWGOL10GIV', 2024);
  assert.strictEqual(r, null);
});

test('buscarFiltro: marca inexistente -> null', () => {
  assert.strictEqual(m.buscarFiltro(dbV, 'TESLA', 'MODEL S', 2023), null);
});
