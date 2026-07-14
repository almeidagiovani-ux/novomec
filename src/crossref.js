const axios = require('axios');
const cheerio = require('cheerio');
const { openOrCreate } = require('./database');

const { db } = openOrCreate('veiculos.db');

// ── Init table ──────────────────────────────────────────────────────────
db.exec(`
  CREATE TABLE IF NOT EXISTS cross_references (
    codigo_original TEXT NOT NULL,
    marca TEXT NOT NULL,
    codigo_marca TEXT NOT NULL,
    consultado_em TEXT DEFAULT (datetime('now','localtime')),
    PRIMARY KEY (codigo_original, marca, codigo_marca)
  )
`);

const stmtInsert = db.prepare(`
  INSERT OR REPLACE INTO cross_references (codigo_original, marca, codigo_marca)
  VALUES (?, ?, ?)
`);

// ── Brand mapping for display ───────────────────────────────────────────
const BRAND_PREFIX = {
  WEGA: 'Wega', FRAM: 'Fram', MANN: 'Mann-Filter', MAHLE: 'Mahle',
  VOX: 'Vox', BOSCH: 'Bosch', FLEETGUARD: 'Fleetguard', BALDWIN: 'Baldwin',
  DONALDSON: 'Donaldson', 'FILTROS BRASIL': 'Filtros Brasil', AUTHOMIX: 'Authomix',
  TURBO: 'Turbo', MOTORFIX: 'Motorfix', JAPANPARTS: 'Japanparts',
  PURFLUX: 'Purflux', KNECHT: 'Knecht', 'METAL LEVE': 'Metal Leve',
  PUROLATOR: 'Purolator', WIX: 'Wix', DELPHI: 'Delphi', HENGST: 'Hengst',
};

const BRANDS_OF_INTEREST = ['WEGA', 'FRAM', 'MANN', 'MAHLE', 'VOX', 'BOSCH',
  'FLEETGUARD', 'BALDWIN', 'FILTROS BRASIL', 'AUTHOMIX', 'TURBO', 'MOTORFIX',
  'PURFLUX', 'METAL LEVE', 'WIX', 'DELPHI', 'HENGST', 'KNECHT', 'DONALDSON'];

// Words to filter out from cross-reference results
const NOISE_WORDS = new Set([
  'OLEO', 'FILTRO', 'FILTROS', 'COM', 'LEO', 'MOTOR', 'FILTER', 'FILTERS',
  'TURBO', 'BLINDADO', 'ARGENTINA', 'NACIONAL', 'ANTIGO', 'EUROPE', 'EVO',
  'HB20', 'ATOS', 'LIFAN', 'HON', 'SABARU', 'MANN', 'HUMMEL', 'MULTI',
  'FIT/IX35/TUCSON', '2015', '2025', '2012', '024', '000', 'LEVE',
]);

// Valid code pattern: must have letters + digits, no standalone short words
function isValidCode(code) {
  if (code.length < 3 || code.length > 15) return false;
  if (!/[0-9]/.test(code)) return false;
  if (NOISE_WORDS.has(code)) return false;
  // Must have at least 2 chars that are not digits (has meaningful letters)
  if ((code.match(/[A-Z]/g) || []).length < 1) return false;
  // Exclude standalone numbers
  if (/^\d+$/.test(code)) return false;
  return true;
}

// ── Scrape cross-refs for a given filter code ───────────────────────────
async function buscarEquivalentes(codigoOriginal) {
  // Check cache first
  const cached = db.prepare('SELECT * FROM cross_references WHERE codigo_original = ?').all(codigoOriginal);
  if (cached.length > 0) {
    console.log(`Crossref cache HIT: ${codigoOriginal}, ${cached.length} entries`);
    const result = {};
    for (const r of cached) {
      if (!result[r.marca]) result[r.marca] = [];
      result[r.marca].push(r.codigo_marca);
    }
    return result;
  }
  console.log(`Crossref cache MISS: ${codigoOriginal}, scraping...`);

  try {
    const resp = await axios.get(`https://www.conversordefiltros.com.br/filtro/${codigoOriginal}`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
      timeout: 15000
    });

    // Use product page first (it has richer cross-ref data), fall back to search page
    let html = resp.data;
    try {
      const searchResp = await axios.get(`https://www.conversordefiltros.com.br/buscar?q=${codigoOriginal}`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
        timeout: 15000
      });
      const $s = cheerio.load(searchResp.data);
      // Only use search page if it has more links with brand names
      if ($s('a[href*="/filtro/"]').length > $('a[href*="/filtro/"]').length * 2) {
        html = searchResp.data;
      }
    } catch {
      // keep product page html
    }

    const $ = cheerio.load(html);
    const equivalents = {};

    console.log(`Crossref scraper: ${codigoOriginal}, found ${$('a[href*="/filtro/"]').length} links`);
    // Extract from structured product links: each equivalence is a link with brand name in text
    $('a[href*="/filtro/"]').each((i, el) => {
      const href = $(el).attr('href');
      const text = $(el).text().trim().toUpperCase();
      const code = href.replace('/filtro/', '').split('/')[0].toUpperCase();
      
      if (!code || code === codigoOriginal.toUpperCase()) return;
      if (text.includes('COMPRAR') || text.includes('PREÇO') || text.includes('PRECO') || text.length > 150) return;

      // Clean code
      const clean = code.replace(/[^A-Z0-9\/\.\-]/g, '');
      if (!isValidCode(clean)) return;

      // Determine brand from text: try each brand
      for (const brand of BRANDS_OF_INTEREST) {
        const b = ` ${brand}`;
        if (text.includes(b) || text.endsWith(b) || text.startsWith(`${brand} `)) {
          if (!equivalents[brand]) equivalents[brand] = new Set();
          equivalents[brand].add(clean);
          break;
        }
      }
    });

    // Summarize found brands before saving
    const brandSummary = Object.entries(equivalents).map(([b, s]) => `${b}: ${[...s].length} codes`).join(', ');
    console.log(`Crossref scraped: ${codigoOriginal}, brands: ${brandSummary}`);

    // Convert Sets to arrays and save to DB
    const result = {};
    for (const [brand, codes] of Object.entries(equivalents)) {
      const arr = [...codes];
      result[brand] = arr;
      for (const code of arr) {
        stmtInsert.run(codigoOriginal, brand, code);
      }
    }

    return result;
  } catch (err) {
    console.warn(`Cross-ref scrape failed for ${codigoOriginal}:`, err.message);
    return {};
  }
}

module.exports = { buscarEquivalentes, BRAND_PREFIX, BRANDS_OF_INTEREST };
