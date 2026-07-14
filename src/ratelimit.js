'use strict';

// Rate limiting + circuit breaker para chamadas recebidas e APIs externas.
// Tudo em memória, sem dependências externas (SDD.md: logging/lib local).

function _agora() { return Date.now(); }

// ── Limitador de entrada (por IP) — janela deslizante ──────────────────
function criarLimitadorIncoming({ janelaMs = 60000, max = 200 } = {}) {
  const hits = new Map(); // key -> number[]

  function permitido(key) {
    const t = _agora();
    const janela = hits.get(key) || [];
    const dentro = janela.filter(ts => t - ts < janelaMs);
    if (dentro.length >= max) {
      hits.set(key, dentro);
      return { ok: false, restante: 0, retryAposMs: Math.max(0, janelaMs - (t - dentro[0])) };
    }
    dentro.push(t);
    hits.set(key, dentro);
    return { ok: true, restante: max - dentro.length, retryAposMs: 0 };
  }

  function limpar() {
    const t = _agora();
    for (const [k, v] of hits) {
      const f = v.filter(ts => t - ts < janelaMs);
      if (f.length) hits.set(k, f); else hits.delete(k);
    }
  }

  return { permitido, limpar };
}

// ── Portão de provedor externo ──────────────────────────────────────────
// Protege cotas diárias (API-Brasil, FIPE, Rapidapid) com:
//  - espaçamento mínimo entre chamadas (minIntervaloMs)
//  - contagem por janela (maxPorJanela / janelaContagemMs)
//  - circuit breaker: N falhas consecutivas abrem o circuito por resfriamentoMs
function criarPortaoProvedor(nome, {
  minIntervaloMs = 800,
  maxPorJanela = 1000,
  janelaContagemMs = 24 * 60 * 60 * 1000,
  maxFalhasConsecutivas = 5,
  resfriamentoMs = 120000,
} = {}) {
  let ultimo = 0;
  const contagem = [];
  let falhas = 0;
  let abertoAte = 0;

  // Executa fn() protegido. Retorna { chamou, valor, erro, motivo }.
  async function comProtecao(fn) {
    const t = _agora();
    if (t < abertoAte) {
      return { chamou: false, valor: null, erro: null, motivo: 'circuito_aberto' };
    }
    const recentes = contagem.filter(ts => t - ts < janelaContagemMs);
    contagem.length = 0;
    contagem.push(...recentes);
    if (recentes.length >= maxPorJanela) {
      abertoAte = t + resfriamentoMs;
      return { chamou: false, valor: null, erro: null, motivo: 'cota_janela_excedida' };
    }
    const espera = minIntervaloMs - (t - ultimo);
    if (espera > 0) await new Promise(r => setTimeout(r, espera));
    try {
      const valor = await fn();
      ultimo = _agora();
      contagem.push(ultimo);
      falhas = 0;
      return { chamou: true, valor, erro: null, motivo: null };
    } catch (erro) {
      ultimo = _agora();
      falhas += 1;
      if (falhas >= maxFalhasConsecutivas) abertoAte = _agora() + resfriamentoMs;
      return { chamou: true, valor: null, erro: erro && erro.message ? erro.message : String(erro), motivo: null };
    }
  }

  function estado() {
    const t = _agora();
    return {
      nome,
      circuito_aberto: t < abertoAte,
      falhas_consecutivas: falhas,
      chamadas_na_janela: contagem.filter(ts => t - ts < janelaContagemMs).length,
    };
  }

  return { nome, comProtecao, estado };
}

module.exports = { criarLimitadorIncoming, criarPortaoProvedor };
