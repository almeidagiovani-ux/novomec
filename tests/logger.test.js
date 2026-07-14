'use strict';
const test = require('node:test');
const assert = require('node:assert');
const logger = require('../src/logger');
const { chamar } = require('../src/extcalls');

test('logger.fallback emite evento estruturado', () => {
  const linha = logger.fallback({ etapa: 'oleo', de: 'catalogo_local', para: 'rapidapid', placa: 'ABC1D23', motivo: 'teste' });
  assert.strictEqual(linha.evento, 'fallback');
  assert.strictEqual(linha.nivel, 'aviso');
  assert.strictEqual(linha.etapa, 'oleo');
  assert.strictEqual(linha.de, 'catalogo_local');
  assert.strictEqual(linha.para, 'rapidapid');
  assert.strictEqual(linha.placa, 'ABC1D23');
});

test('logger.api registra chamada externa', () => {
  const linha = logger.api({ provider: 'fipe', acao: 'consultarFipe', status: 'ok', duracaoMs: 12 });
  assert.strictEqual(linha.evento, 'api_externa');
  assert.strictEqual(linha.provider, 'fipe');
  assert.strictEqual(linha.status, 'ok');
});

test('extcalls.chamar executa fn e devolve valor', async () => {
  const r = await chamar('rapidapid', 'consultarLubrificantes', async () => ({ oleo: { viscosity: '0W30' } }));
  assert.strictEqual(r.bloqueado, false);
  assert.strictEqual(r.erro, null);
  assert.deepStrictEqual(r.valor, { oleo: { viscosity: '0W30' } });
});

test('extcalls.chamar: provedor desconhecido retorna erro', async () => {
  const r = await chamar('nao-existe', 'x', async () => 1);
  assert.strictEqual(r.erro, 'provedor_desconhecido');
});
