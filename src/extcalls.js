'use strict';

// Configura os provedores externos e centraliza a proteção de cota
// (rate limit + circuit breaker) e o log estruturado de cada chamada.

const { criarPortaoProvedor } = require('./ratelimit');
const logger = require('./logger');

const provedores = {
  placasbrasil: criarPortaoProvedor('placasbrasil', {
    minIntervaloMs: 200, maxPorJanela: 5000, maxFalhasConsecutivas: 8, resfriamentoMs: 60000,
  }),
  'api-brasil': criarPortaoProvedor('api-brasil', {
    minIntervaloMs: 800, maxPorJanela: 1000, maxFalhasConsecutivas: 5, resfriamentoMs: 120000,
  }),
  fipe: criarPortaoProvedor('fipe', {
    minIntervaloMs: 800, maxPorJanela: 1000, maxFalhasConsecutivas: 5, resfriamentoMs: 120000,
  }),
  rapidapid: criarPortaoProvedor('rapidapid', {
    minIntervaloMs: 1000, maxPorJanela: 500, maxFalhasConsecutivas: 5, resfriamentoMs: 120000,
  }),
};

// Executa fn() protegida pelo portão do provedor, registrando o resultado.
// Retorna { bloqueado, erro, valor }.
async function chamar(provider, acao, fn) {
  const p = provedores[provider];
  if (!p) {
    logger.api({ provider, acao, status: 'erro', duracaoMs: 0, erro: 'provedor_desconhecido' });
    return { bloqueado: false, erro: 'provedor_desconhecido', valor: null };
  }
  const inicio = Date.now();
  const r = await p.comProtecao(fn);
  const duracaoMs = Date.now() - inicio;
  if (!r.chamou) {
    logger.api({ provider, acao, status: 'bloqueado', duracaoMs, erro: r.motivo });
    return { bloqueado: true, erro: r.motivo, valor: null };
  }
  if (r.erro) {
    logger.api({ provider, acao, status: 'erro', duracaoMs, erro: r.erro });
    return { bloqueado: false, erro: r.erro, valor: null };
  }
  logger.api({ provider, acao, status: 'ok', duracaoMs });
  return { bloqueado: false, erro: null, valor: r.valor };
}

function estados() {
  return Object.values(provedores).map(p => p.estado());
}

module.exports = { provedores, chamar, estados };
