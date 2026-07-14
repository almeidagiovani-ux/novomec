const fs = require('fs');
const path = require('path');

// Base nacional de lubrificação (carros brasileiros 2012-2026).
// Fonte: gerada a partir de conhecimento de manuais nacionais — NÃO é 100% fidedigna.
// Sempre exibida com verificado=false ("conferir manual OEM").
// A oficina deve validar e, quando confirmar, promover para oleo_specs (curado).

let cache = null;

function carregar() {
  if (cache) return cache;
  const fp = path.join(__dirname, '..', 'data', 'oleo_brasil.json');
  if (!fs.existsSync(fp)) { cache = []; return cache; }
  try {
    cache = JSON.parse(fs.readFileSync(fp, 'utf8'));
  } catch (e) {
    console.error('Erro ao carregar data/oleo_brasil.json:', e.message);
    cache = [];
  }
  return cache;
}

function norm(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
}

function consultarOleoBrasil(marca, modelo, ano, motor) {
  const db = carregar();
  if (!db.length) return null;
  const m = norm(marca);
  const mo = norm(modelo);
  const an = parseInt(ano) || 0;
  const mot = norm(motor);

  let melhor = null;
  let melhorScore = -1;

  for (const r of db) {
    if (norm(r.marca) !== m) continue;
    if (mo && norm(r.modelo) !== mo) continue;

    let score = 0;
    // Prioriza match de motorização (mais específico)
    if (mot && r.motorizacao && norm(r.motorizacao).includes(mot)) score += 2;
    // Ano próximo conta como bônus (óleo raramente muda entre anos p/ mesmo motor)
    if (an && r.ano_modelo) {
      const diff = Math.abs(an - r.ano_modelo);
      if (diff <= 2) score += 1;
    }

    if (score > melhorScore) {
      melhorScore = score;
      melhor = r;
    }
  }

  if (!melhor) return null;

  return {
    viscosidade: melhor.viscosidade_recomendada || null,
    capacidade_litros: melhor.capacidade_oleo_litros != null ? Math.round(melhor.capacidade_oleo_litros * 10) / 10 : null,
    certificacao: melhor.norma_especifica || null,
    motorizacao: melhor.motorizacao || null,
    ano_modelo: melhor.ano_modelo || null,
    fonte: 'base nacional BR (IA) — conferir manual OEM',
    verificado: false,
  };
}

module.exports = { consultarOleoBrasil, carregar };
