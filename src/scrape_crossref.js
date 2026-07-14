const axios = require('axios');
const cheerio = require('cheerio');

async function scrapeFiltro(code) {
  const resp = await axios.get(`https://www.conversordefiltros.com.br/filtro/${code}`, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
    timeout: 20000
  });
  const $ = cheerio.load(resp.data);
  
  // Print ALL text content for analysis
  const text = $('body').text().replace(/\s+/g, ' ').trim();
  
  // Find equivalence patterns: Brand CODE
  const eqPattern = /(WEGA|FRAM|MANN[-\s]?FILTER|MAHLE|VOX|BOSCH|FLEETGUARD|BALDWIN|DONALDSON)\s+([A-Z0-9][A-Z0-9\/\-\.]+)/gi;
  let match;
  const equivalences = [];
  while ((match = eqPattern.exec(text)) !== null) {
    const brand = match[1].trim();
    const prodCode = match[2].trim();
    if (prodCode.length <= 20 && prodCode.length >= 3) {
      equivalences.push({ brand, code: prodCode });
    }
  }

  // Deduplicate
  const seen = new Set();
  const unique = equivalences.filter(e => {
    const key = `${e.brand}|${e.code}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  console.log(`Found ${unique.length} equivalences:`);
  unique.forEach(e => console.log(`  ${e.brand} ${e.code}`));
  
  // Also print unique brands
  const brands = [...new Set(unique.map(e => e.brand))];
  console.log(`\nBrands: ${brands.join(', ')}`);

  // Also try to extract from product links
  console.log('\n=== Product Links ===');
  $('a[href*="/filtro/"]').each((i, el) => {
    const href = $(el).attr('href');
    const txt = $(el).text().trim().replace(/\s+/g, ' ');
    if (txt && txt.length < 100 && !txt.includes('Comprar') && !txt.includes('preço')) {
      console.log(`  ${txt} -> ${href}`);
    }
  });
}

const code = process.argv[2] || 'PSL55';
scrapeFiltro(code);
