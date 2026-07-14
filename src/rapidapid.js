const axios = require('axios');
const ext = require('./extcalls');
const logger = require('./logger');

const API_HOST = 'car-lubricant-advisor.p.rapidapi.com';

const BRAND_MAP = {
  FIAT: 910014,
  VOLKSWAGEN: 910036,
  VW: 910036,
  FORD: 910015,
  CHEVROLET: 910070,
  GM: 910070,
  RENAULT: 910030,
  TOYOTA: 910040,
  HONDA: 910049,
  HYUNDAI: 910057,
  NISSAN: 910042,
  PEUGEOT: 910027,
  CITROEN: 910010,
  MERCEDESBENZ: 910022,
  MERCEDES: 910022,
  BMW: 910005,
  MITSUBISHI: 910055,
  SUZUKI: 910050,
  MAZDA: 910043,
  KIA: 910064,
  JEEP: 910058,
  LANDROVER: 910019,
  VOLVO: 910037,
  PORSCHE: 910029,
  AUDI: 910052,
  IVECO: 910079,
  CHRYSLER: 913535,
  DODGE: 913541,
};

const MODEL_NOISE = new Set([
  'CHEVROLET', 'GM', 'VOLKSWAGEN', 'VW', 'FIAT', 'FORD', 'RENAULT',
  'TOYOTA', 'HONDA', 'HYUNDAI', 'KIA', 'MOTORS', 'SEDAN', 'HATCH',
  'AUTOMOVEL', 'VEICULO', 'FLEX', 'GASOLINA', 'DIESEL',
]);

function compact(value) {
  return String(value || '')
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9]/g, '');
}

function normalize(value) {
  return String(value || '')
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9.,/\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getApiKey() {
  return process.env.X_RAPIDAPI_KEY || process.env.RAPIDAPID_API_KEY || '';
}

function getHeaders() {
  return {
    'Content-Type': 'application/json',
    'x-rapidapi-host': API_HOST,
    'x-rapidapi-key': getApiKey(),
  };
}

function getBrandId(marca) {
  const value = compact(marca);
  const match = Object.entries(BRAND_MAP).find(([name]) => value.includes(name));
  return match?.[1] ?? null;
}

function parseYearRange(name) {
  const match = normalize(name).match(/\b((?:19|20)\d{2})\s*[-/]\s*((?:19|20)\d{2})?/);
  if (!match) return null;
  return { start: Number(match[1]), end: match[2] ? Number(match[2]) : 9999 };
}

function yearValue(value) {
  return Number.parseInt(String(value || '').replace(/[^0-9]/g, '').slice(0, 4), 10) || 0;
}

function modelTokens(value) {
  return normalize(value)
    .replace(/[.,/-]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 1 && !MODEL_NOISE.has(token) && !/^\d{4}$/.test(token));
}

function displacement(value) {
  return normalize(value).replace(',', '.').match(/\b\d\.\d\b/)?.[0] || null;
}

function valves(value) {
  return new Set(normalize(value).match(/\b(?:8|12|16|20|24|32)V\b/g) || []);
}

function selectModel(models, modelo, ano) {
  if (!Array.isArray(models) || models.length === 0) return null;
  const tokens = modelTokens(modelo);
  const primary = tokens[0];
  if (!primary) return null;
  const targetYear = yearValue(ano);

  const ranked = models.flatMap((model) => {
    const name = normalize(model?.name);
    if (!name.includes(primary)) return [];
    const range = parseYearRange(name);
    if (range && targetYear && (targetYear < range.start || targetYear > range.end)) return [];
    const matches = tokens.filter((token) => name.includes(token)).length;
    const coverage = matches / tokens.length;
    const score = Math.round(60 + coverage * 20 + (range && targetYear ? 20 : 0));
    return [{ id: model.id, name: model.name, score, yearMatched: Boolean(range && targetYear) }];
  }).sort((left, right) => right.score - left.score || String(left.name).localeCompare(String(right.name)));

  return ranked[0] || null;
}

function selectType(types, ano, motor) {
  if (!Array.isArray(types) || types.length === 0) return null;
  const targetYear = yearValue(ano);
  const targetDisplacement = displacement(motor);
  const targetValves = valves(motor);

  const ranked = types.flatMap((type) => {
    const name = normalize(type?.name);
    const range = parseYearRange(name);
    if (range && targetYear && (targetYear < range.start || targetYear > range.end)) return [];

    const candidateDisplacement = displacement(name);
    if (targetDisplacement && candidateDisplacement && targetDisplacement !== candidateDisplacement) {
      return [];
    }
    const candidateValves = valves(name);
    if (
      targetValves.size > 0 &&
      candidateValves.size > 0 &&
      !Array.from(targetValves).some((item) => candidateValves.has(item))
    ) {
      return [];
    }

    let score = range && targetYear ? 35 : 10;
    if (targetDisplacement && candidateDisplacement) score += 45;
    if (
      targetValves.size > 0 &&
      candidateValves.size > 0 &&
      Array.from(targetValves).some((item) => candidateValves.has(item))
    ) score += 15;
    return [{
      id: type.id,
      name: type.name,
      score,
      yearMatched: Boolean(range && targetYear),
      engineMatched: Boolean(targetDisplacement && candidateDisplacement),
    }];
  }).sort((left, right) => right.score - left.score || String(left.name).localeCompare(String(right.name)));

  const best = ranked[0];
  if (!best) return null;
  const runnerUp = ranked[1];
  const unambiguous = !runnerUp || best.score - runnerUp.score >= 10;
  if (targetDisplacement && !best.engineMatched) return null;
  if (!targetDisplacement && !unambiguous) return null;
  return { ...best, unambiguous };
}

async function request(path) {
  const response = await axios.get(`https://${API_HOST}${path}`, {
    headers: getHeaders(),
    timeout: 15_000,
  });
  return response.data;
}

async function consultarLubrificantes(marca, modelo, ano, motor) {
  const apiKey = getApiKey();
  if (!apiKey || apiKey.includes('exemplo') || apiKey.includes('SEU')) return null;

  const result = await ext.chamar('rapidapid', 'consultarLubrificantes', async () => {
    const brandId = getBrandId(marca);
    if (!brandId) return null;

    const model = selectModel(await request(`/carmodels/${brandId}`), modelo, ano);
    if (!model) return null;
    const type = selectType(await request(`/cartypes/${model.id}`), ano, motor);
    if (!type) return null;

    const confidence = Math.min(100, Math.round((model.score + type.score) / 2));
    const exact = confidence >= 80 && type.unambiguous && (!motor || type.engineMatched);
    if (!exact) return null;

    const [oleo, arrefecimento] = await Promise.all([
      request(`/oilspecs/${type.id}`).catch(() => null),
      request(`/coolantspec/${type.id}`).catch(() => null),
    ]);
    if (!oleo || (!oleo.viscosity && oleo.capacityL == null && !oleo.certification)) return null;

    return {
      provider: 'Car Lubricant Advisor',
      vehicleId: type.id,
      oleo,
      arrefecimento,
      correspondencia: {
        marcaId: brandId,
        modeloId: model.id,
        modeloNome: model.name,
        tipoId: type.id,
        tipoNome: type.name,
        pontuacao: confidence,
        exata: exact,
      },
    };
  });

  if (result.bloqueado) {
    logger.fallback({ etapa: 'oleo', de: 'catalogo_local', para: 'rapidapid', motivo: `provedor_bloqueado:${result.erro}` });
    return null;
  }
  if (result.erro) {
    logger.fallback({ etapa: 'oleo', de: 'catalogo_local', para: 'rapidapid', motivo: `erro:${result.erro}` });
    return null;
  }
  return result.valor;
}

module.exports = {
  consultarLubrificantes,
  BRAND_MAP,
  _internals: { compact, parseYearRange, selectModel, selectType },
};
