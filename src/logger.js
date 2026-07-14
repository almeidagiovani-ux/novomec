'use strict';

// Logger estruturado local (JSON lines) — sem dependência de serviço externo.
// Grava no console e, opcionalmente, em logs/novomec.log no disco.

const fs = require('fs');
const path = require('path');

const LOG_DIR = path.join(__dirname, '..', 'logs');
const LOG_FILE = path.join(LOG_DIR, 'novomec.log');

let gravarArquivo = false;
try {
  if (!fs.existsSync(LOG_DIR)) fs.mkdirSync(LOG_DIR, { recursive: true });
  gravarArquivo = true;
} catch {
  gravarArquivo = false;
}

function emitir(nivel, evento, dados) {
  const linha = { ts: new Date().toISOString(), nivel, evento, ...dados };
  const saida = JSON.stringify(linha);
  if (nivel === 'erro') console.error(saida);
  else console.log(saida);
  if (gravarArquivo) {
    try { fs.appendFileSync(LOG_FILE, saida + '\n'); } catch { /* swallow */ }
  }
  return linha;
}

const logger = {
  info: (evento, dados = {}) => emitir('info', evento, dados),
  warn: (evento, dados = {}) => emitir('aviso', evento, dados),
  error: (evento, dados = {}) => emitir('erro', evento, dados),

  // Registra quando e por que um fallback foi acionado.
  fallback: ({ etapa, de, para, placa = null, motivo }) =>
    emitir('aviso', 'fallback', { etapa, de, para, placa, motivo }),

  // Registra chamada a API externa (ok / erro / bloqueada por rate limit).
  api: ({ provider, acao, status, duracaoMs, erro = null }) =>
    emitir(status === 'erro' ? 'erro' : 'info', 'api_externa', { provider, acao, status, duracaoMs, erro }),

  cache: ({ acao, placa = null }) => emitir('info', 'cache', { acao, placa }),
};

module.exports = logger;
