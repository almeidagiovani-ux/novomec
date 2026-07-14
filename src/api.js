const axios = require('axios');
const placasbrasil = require('./placasbrasil');
const ext = require('./extcalls');
const logger = require('./logger');

const FIPE_BASE_URL = 'https://fipe.parallelum.com.br/api/v2';

function isApiBrasilEnabled() {
  return /^true$/i.test(String(process.env.ENABLE_APIBRASIL || '').trim());
}

function configuredToken(name) {
  const token = String(process.env[name] || '').trim();
  if (!token || token.includes('exemplo') || token.includes('SEU_TOKEN') || token.includes('SUA_CHAVE')) {
    return null;
  }
  return token;
}

function fipeRequestConfig() {
  const token = configuredToken('FIPE_API_TOKEN');
  return {
    timeout: 10000,
    headers: token ? { 'X-Subscription-Token': token } : undefined,
  };
}

function normalize(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9.]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function tokens(value) {
  return normalize(value).split(' ').filter(Boolean);
}

function selectBrand(brands, requestedBrand) {
  const requested = tokens(requestedBrand).filter((token) => token !== 'GM');
  if (!requested.length) return null;

  const matches = brands.filter((brand) => {
    const available = new Set(tokens(brand.name));
    return requested.every((token) => available.has(token));
  });
  return matches.length === 1 ? matches[0] : null;
}

function selectModel(models, requestedBrand, requestedModel, modelDetails) {
  const brandTokens = new Set(tokens(requestedBrand));
  brandTokens.add('GM');
  const requiredTokens = [...new Set(tokens(requestedModel).filter((token) => !brandTokens.has(token)))];
  if (!requiredTokens.length) return null;

  const details = normalize(modelDetails);
  const detailTokens = new Set(tokens(modelDetails));
  const candidates = models
    .filter((model) => {
      const available = new Set(tokens(model.name));
      return requiredTokens.every((token) => available.has(token));
    })
    .map((model) => {
      const modelNormalized = normalize(model.name);
      const available = new Set(tokens(model.name));
      const matchedDetails = [...detailTokens].filter((token) => available.has(token)).length;
      const exact = Boolean(details) && modelNormalized === details;
      return { model, exact, score: exact ? 10000 : matchedDetails };
    })
    .sort((a, b) => b.score - a.score);

  if (!candidates.length) return null;
  if (candidates[0].exact) return candidates[0].model;
  if (candidates.length === 1) return candidates[0].model;

  const [best, runnerUp] = candidates;
  return best.score > runnerUp.score ? best.model : null;
}

function selectYear(years, requestedYear, requestedFuel) {
  const year = Number.parseInt(String(requestedYear || ''), 10);
  const candidates = Number.isFinite(year)
    ? years.filter((item) => String(item.code).startsWith(`${year}-`))
    : years;

  if (candidates.length === 1) return candidates[0];
  if (!candidates.length || !requestedFuel) return null;

  const fuel = normalize(requestedFuel);
  const aliases = fuel.includes('DIESEL')
    ? ['DIESEL']
    : fuel.includes('GASOLINA')
      ? ['GASOLINA']
      : fuel.includes('ALCOOL') || fuel.includes('ETANOL')
        ? ['ALCOOL', 'ETANOL']
        : fuel.includes('FLEX')
          ? ['FLEX', 'GASOLINA', 'ALCOOL', 'ETANOL']
          : [];
  const matches = candidates.filter((item) => aliases.some((alias) => normalize(item.name).includes(alias)));
  return matches.length === 1 ? matches[0] : null;
}

function mapFipeResponse(data) {
  return {
    fipe_encontrado: true,
    codigo_fipe: data.codeFipe || data.code || data.FipeCode || null,
    valor_fipe: data.price || data.Price || null,
    marca_fipe: data.brand || data.Brand || null,
    nome_fipe: data.model || data.Model || null,
    ano_fipe: data.modelYear || data.ModelYear || null,
    combustivel: data.fuel || data.Fuel || null,
    mes_referencia: data.referenceMonth || data.ReferenceMonth || null,
  };
}

// Plate identity comes from the free provider. The paid APIBrasil fallback is opt-in only.
async function consultarPlaca(placa) {
  const r1 = await ext.chamar('placasbrasil', 'consultarPlaca', () => placasbrasil.consultarPlaca(placa));
  if (r1.valor) return r1.valor;

  const apiBrasilEnabled = isApiBrasilEnabled();
  const fallbackTarget = apiBrasilEnabled ? 'api-brasil' : 'nulo';
  const reason = r1.bloqueado
    ? `provedor_bloqueado:${r1.erro}`
    : r1.erro
      ? `erro:${r1.erro}`
      : 'sem_dados';
  logger.fallback({ etapa: 'placa', de: 'placasbrasil', para: fallbackTarget, placa, motivo: reason });

  const token = configuredToken('PLACA_API_TOKEN');
  if (apiBrasilEnabled && token) {
    const r2 = await ext.chamar('api-brasil', 'consultarPlaca', async () => {
      const resp = await axios.post(
        'https://gateway.apibrasil.io/api/v2/vehicles/dados',
        { placa },
        {
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          timeout: 15000,
        },
      );
      return resp.data;
    });
    if (r2.valor) return r2.valor;
    if (r2.bloqueado) {
      logger.fallback({ etapa: 'placa', de: 'api-brasil', para: 'nulo', placa, motivo: `provedor_bloqueado:${r2.erro}` });
    } else if (r2.erro) {
      logger.warn('api-brasil placa indisponivel', { placa, erro: r2.erro });
    }
  }

  return null;
}

// Free FIPE API by Deivid Fortuna/Parallelum. It enriches identity and value only.
async function consultarFipe(marca, modelo, ano, detalhesModelo, combustivel) {
  if (!marca || !modelo) return null;

  const r = await ext.chamar('fipe', 'consultarFipe', async () => {
    const config = fipeRequestConfig();
    const marcas = await axios.get(`${FIPE_BASE_URL}/cars/brands`, config);
    const marcaData = selectBrand(marcas.data, marca);
    if (!marcaData) return null;

    const modelos = await axios.get(`${FIPE_BASE_URL}/cars/brands/${marcaData.code}/models`, config);
    const modeloData = selectModel(modelos.data, marca, modelo, detalhesModelo);
    if (!modeloData) return null;

    const anos = await axios.get(
      `${FIPE_BASE_URL}/cars/brands/${marcaData.code}/models/${modeloData.code}/years`,
      config,
    );
    const anoData = selectYear(anos.data, ano, combustivel);
    if (!anoData) return null;

    return buscarFipePorAno(marcaData.code, modeloData.code, anoData.code, config);
  });

  if (r.bloqueado) {
    logger.fallback({ etapa: 'fipe', de: 'fipe', para: 'nulo', motivo: `provedor_bloqueado:${r.erro}` });
    return null;
  }
  return r.valor;
}

async function buscarFipePorAno(codMarca, codModelo, codAno, config = fipeRequestConfig()) {
  const resp = await axios.get(
    `${FIPE_BASE_URL}/cars/brands/${codMarca}/models/${codModelo}/years/${codAno}`,
    config,
  );
  return mapFipeResponse(resp.data);
}

async function consultarFipePorPlaca(placa) {
  const token = configuredToken('PLACA_API_TOKEN');
  if (isApiBrasilEnabled() && token) {
    const r = await ext.chamar('api-brasil', 'consultarFipePorPlaca', async () => {
      const resp = await axios.post(
        'https://gateway.apibrasil.io/api/v2/vehicles/fipe',
        { placa },
        {
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          timeout: 15000,
        },
      );
      const data = resp.data;
      return {
        fipe_encontrado: true,
        codigo_fipe: data.codigo_fipe || data.codigoFipe || null,
        valor_fipe: data.valor || data.Valor || null,
        marca_fipe: data.marca || data.Marca || null,
        nome_fipe: data.modelo || data.Modelo || null,
        ano_fipe: data.ano_modelo || data.anoModelo || null,
        mes_referencia: data.mes_referencia || data.mesReferencia || null,
        combustivel: data.combustivel || data.Combustivel || null,
      };
    });
    if (r.valor) return r.valor;
  }

  return { fipe_encontrado: false };
}

module.exports = {
  consultarPlaca,
  consultarFipe,
  consultarFipePorPlaca,
  _internals: {
    isApiBrasilEnabled,
    mapFipeResponse,
    normalize,
    selectBrand,
    selectModel,
    selectYear,
  },
};
