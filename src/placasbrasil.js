const cheerio = require('cheerio');

function normalizar(strong) {
  return strong
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[:\n\r]/g, '')
    .replace(/[^a-z0-9\/\s]/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

async function consultarPlaca(placa) {
  const url = `https://placasbrasil.com/placa/${placa}`;

  const resp = await fetch(url, {
    headers: {
      accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
      'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    },
    signal: AbortSignal.timeout(15000),
  });

  if (!resp.ok) return null;

  const html = await resp.text();
  const $ = cheerio.load(html);

  const raw = {};

  $('.card-detail').each((_, el) => {
    const label = normalizar($(el).find('strong').text());
    let value = $(el).find('span').text().trim();
    if (!value || value.includes('Desbloquear') || value.includes('desbloquear')) value = '';
    raw[label] = value;
  });

  const modeloRaw = raw['marca/modelo'] || raw['marca modelo'] || '';
  const anoStr = raw['ano'] || '';
  const anoParts = anoStr ? anoStr.split('/') : [];

  return {
    placa,
    marca: extrairMarca(modeloRaw),
    modelo: modeloRaw,
    modelo_original: modeloRaw,
    ano: anoStr || null,
    ano_modelo: anoParts[1] ? parseInt(anoParts[1]) : null,
    ano_fabricacao: anoParts[0] ? parseInt(anoParts[0]) : null,
    cor: raw['cor'] || null,
    chassi: raw['chassi'] || null,
    combustivel: raw['combustivel'] || null,
    cilindradas: raw['cilindradas'] ? parseInt(raw['cilindradas']) : null,
    capacidade_passageiros: raw['capacidade passageiros'] ? parseInt(raw['capacidade passageiros']) : null,
    procedencia: raw['procedencia'] || null,
    tipo: raw['tipo'] || null,
    carroceria: raw['carroceria'] || null,
    placa_mercosul: raw['placa nova'] || null,
    placa_antiga: raw['placa antiga'] || null,
  };
}

function extrairMarca(modelo) {
  const m = (modelo || '').toUpperCase();
  if (m.includes('FIAT') || m.includes('PALIO') || m.includes('UNO') || m.includes('SIENA') || m.includes('STRADA') || m.includes('TORO') || m.includes('PULSE') || m.includes('MOBI') || m.includes('CRONOS') || m.includes('TEMPRA') || m.includes('PUNTO') || m.includes('GRAND SIENA') || m.includes('LINEA') || m.includes('DOBLO') || m.includes('IDEA') || m.includes('MAREA') || m.includes('BRAVA') || m.includes('TIPO')) return 'FIAT';
  if (m.includes('VW') || m.includes('VOLKS') || m.includes('GOL') || m.includes('VOYAGE') || m.includes('FOX') || m.includes('POLO') || m.includes('T-CROSS') || m.includes('NIVUS') || m.includes('AMAROK') || m.includes('SAVEIRO') || m.includes('GOLF') || m.includes('JETTA') || m.includes('PASSAT') || m.includes('FUSCA') || m.includes('KOMBI') || m.includes('PARATI') || m.includes('SANTANA') || m.includes('BORA') || m.includes('SPACEFOX') || m.includes('UP')) return 'VOLKSWAGEN';
  if (m.includes('GM') || m.includes('CHEVROLET') || m.includes('ONIX') || m.includes('PRISMA') || m.includes('CRUZE') || m.includes('COBALT') || m.includes('SPIN') || m.includes('TRACKER') || m.includes('S10') || m.includes('MONTANA') || m.includes('CORSA') || m.includes('CELTA') || m.includes('CLASSIC') || m.includes('ASTRA') || m.includes('VECTRA') || m.includes('ZAFIRA') || m.includes('MERIVA') || m.includes('AGILE') || m.includes('SILVERADO') || m.includes('BLAZER') || m.includes('OMEGA') || m.includes('MONZA') || m.includes('KADETT') || m.includes('IPANEMA') || m.includes('TRAILBLAZER') || m.includes('EQUINOX') || m.includes('CAMARO')) return 'CHEVROLET';
  if (m.includes('FORD') || m.includes('KA') || m.includes('FIESTA') || m.includes('FOCUS') || m.includes('ECOSPORT') || m.includes('RANGER') || m.includes('FUSION') || m.includes('ESCORT') || m.includes('CORCEL') || m.includes('DEL REY') || m.includes('BELINA') || m.includes('F1000') || m.includes('F250') || m.includes('F350') || m.includes('F4000') || m.includes('MAVERICK') || m.includes('SIERRA') || m.includes('VERSAILLES') || m.includes('EDGE') || m.includes('MUSTANG')) return 'FORD';
  if (m.includes('RENAULT') || m.includes('SANDERO') || m.includes('LOGAN') || m.includes('KWID') || m.includes('DUSTER') || m.includes('CLIO') || m.includes('MEGANE') || m.includes('SCENIC') || m.includes('FLUENCE') || m.includes('TWINGO') || m.includes('SYMBOL') || m.includes('STEPWAY') || m.includes('OROCH') || m.includes('MASTER')) return 'RENAULT';
  if (m.includes('TOYOTA') || m.includes('COROLLA') || m.includes('ETIOS') || m.includes('HILUX') || m.includes('YARIS') || m.includes('CAMRY') || m.includes('SW4') || m.includes('RAV4')) return 'TOYOTA';
  if (m.includes('HONDA') || m.includes('CIVIC') || m.includes('FIT') || m.includes('HR-V') || m.includes('WR-V') || m.includes('CITY')) return 'HONDA';
  if (m.includes('HYUNDAI') || m.includes('HB20') || m.includes('IX35') || m.includes('TUCSON') || m.includes('CRETA') || m.includes('ELANTRA') || m.includes('SANTA FE') || m.includes('AZERA') || m.includes('H100')) return 'HYUNDAI';
  if (m.includes('JEEP') || m.includes('RENEGADE') || m.includes('COMPASS') || m.includes('WRANGLER') || m.includes('CHEROKEE') || m.includes('GRAND CHEROKEE')) return 'JEEP';
  if (m.includes('NISSAN') || m.includes('KICKS') || m.includes('VERSA') || m.includes('SENTRA') || m.includes('FRONTIER') || m.includes('MARCH')) return 'NISSAN';
  if (m.includes('PEUGEOT') || m.includes('208') || m.includes('308') || m.includes('2008') || m.includes('3008') || m.includes('HOGGAR')) return 'PEUGEOT';
  if (m.includes('CITROEN') || m.includes('C3') || m.includes('C4') || m.includes('C3') || m.includes('AIRCROSS')) return 'CITROEN';
  if (m.includes('MITSUBISHI') || m.includes('PAJERO') || m.includes('L200') || m.includes('OUTLANDER') || m.includes('ASX')) return 'MITSUBISHI';
  if (m.includes('BMW') || m.includes('320I') || m.includes('X1') || m.includes('X3')) return 'BMW';
  if (m.includes('MERCEDES') || m.includes('BENZ') || m.includes('C180') || m.includes('CLA')) return 'MERCEDES-BENZ';
  if (m.includes('AUDI') || m.includes('A3') || m.includes('A4') || m.includes('Q3') || m.includes('Q5')) return 'AUDI';
  if (m.includes('VOLVO') || m.includes('XC60') || m.includes('XC90')) return 'VOLVO';
  if (m.includes('LAND ROVER') || m.includes('RANGE ROVER') || m.includes('EVOQUE')) return 'LAND ROVER';
  return null;
}

module.exports = { consultarPlaca };
