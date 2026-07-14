'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { criarLimitadorIncoming, criarPortaoProvedor } = require('../src/ratelimit');

test('limitador de entrada: respeita o teto da janela', () => {
  const lim = criarLimitadorIncoming({ janelaMs: 1000, max: 3 });
  assert.strictEqual(lim.permitido('ip1').ok, true);
  assert.strictEqual(lim.permitido('ip1').ok, true);
  assert.strictEqual(lim.permitido('ip1').ok, true);
  const bloq = lim.permitido('ip1');
  assert.strictEqual(bloq.ok, false);
  assert.ok(bloq.retryAposMs > 0);
});

test('limitador de entrada: chaves distintas são independentes', () => {
  const lim = criarLimitadorIncoming({ janelaMs: 1000, max: 1 });
  assert.strictEqual(lim.permitido('a').ok, true);
  assert.strictEqual(lim.permitido('b').ok, true);
  assert.strictEqual(lim.permitido('a').ok, false);
});

test('portão de provedor: executa fn com sucesso', async () => {
  const p = criarPortaoProvedor('teste-ok', { minIntervaloMs: 0, maxPorJanela: 10, maxFalhasConsecutivas: 3 });
  const r = await p.comProtecao(() => 42);
  assert.strictEqual(r.chamou, true);
  assert.strictEqual(r.valor, 42);
  assert.strictEqual(r.erro, null);
});

test('portão de provedor: circuit breaker abre após falhas consecutivas', async () => {
  const p = criarPortaoProvedor('teste-falha', {
    minIntervaloMs: 0, maxPorJanela: 1000, maxFalhasConsecutivas: 2, resfriamentoMs: 1000,
  });
  const falha = async () => p.comProtecao(() => { throw new Error('ajax'); });
  await falha();
  await falha();
  const bloq = await p.comProtecao(() => 1);
  assert.strictEqual(bloq.chamou, false);
  assert.strictEqual(bloq.motivo, 'circuito_aberto');
  assert.strictEqual(p.estado().circuito_aberto, true);
});

test('portão de provedor: bloqueia ao estourar cota da janela', async () => {
  const p = criarPortaoProvedor('teste-cota', {
    minIntervaloMs: 0, maxPorJanela: 2, janelaContagemMs: 100000, maxFalhasConsecutivas: 100,
  });
  assert.strictEqual((await p.comProtecao(() => 1)).chamou, true);
  assert.strictEqual((await p.comProtecao(() => 1)).chamou, true);
  const terceiro = await p.comProtecao(() => 1);
  assert.strictEqual(terceiro.chamou, false);
  assert.strictEqual(terceiro.motivo, 'cota_janela_excedida');
});

test('portão de provedor: sucesso zera contador de falhas', async () => {
  const p = criarPortaoProvedor('teste-reset', {
    minIntervaloMs: 0, maxPorJanela: 100, maxFalhasConsecutivas: 2, resfriamentoMs: 1000,
  });
  await p.comProtecao(() => { throw new Error('x'); });
  await p.comProtecao(() => 1); // sucesso zera
  const r = await p.comProtecao(() => { throw new Error('y'); });
  assert.strictEqual(r.chamou, true); // ainda não abriu (só 1 falha consecutiva)
});
