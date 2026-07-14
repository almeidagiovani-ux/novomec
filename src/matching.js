/**
 * Normalização e matching de nomes de veículos.
 * O problema: API de placa retorna "FIAT/PALIO FIRE" mas a base local
 * pode ter "Palio Fire 1.0". Precisamos normalizar ambos para comparar.
 */

// Remove acentos, uppercase, caracteres especiais (preserva pontos e tracos em numeros)
function normalize(str) {
  if (!str) return '';
  return str
    .toUpperCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '') // remove acentos
    .replace(/[^A-Z0-9\s/.\-]/g, ' ')  // troca especiais por espaço
    .replace(/\s+/g, ' ')              // colapsa espaços
    .trim();
}

// Sepaga marca do modelo em strings tipo "FIAT/PALIO FIRE" ou "GM/ONIX PLUS"
function splitMarcaModelo(raw) {
  if (!raw) return { marca: '', modelo: '' };

  // Tenta separar por /
  const bar = raw.indexOf('/');
  if (bar > 0) {
    return {
      marca: normalize(raw.slice(0, bar)),
      modelo: normalize(raw.slice(bar + 1)),
    };
  }

  const n = normalize(raw);
  return { marca: n, modelo: n };
}

// Remove palavras genéricas e marca repetida do modelo
function limpaModelo(modeloRaw, marcaRaw) {
  let m = normalize(modeloRaw);
  const marca = normalize(marcaRaw);

  // Remove marca do início do modelo (ex: "FIAT PALIO" → "PALIO")
  if (m.startsWith(marca)) {
    m = m.slice(marca.length).trim();
  }

  // Remove palavras genéricas que não ajudam no matching
  const genericas = [
    'CARRO', 'AUTOMOVEL', 'AUTOMÓVEL', 'VEICULO', 'VEÍCULO',
    'PASSAGEIRO', 'NACIONAL', 'IMPORTADO', 'FLEX', 'FLEXIVEL',
    'FLEXÍVEL', 'TURBO', 'GASOLINA', 'ALCOOL', 'ÁLCOOL', 'DIESEL',
    'GAS', 'GNV', 'HIBRIDO', 'HÍBRIDO', 'ELETRICO', 'ELÉTRICO',
  ];
  for (const g of genericas) {
    const regex = new RegExp(`\\b${g}\\b`, 'g');
    m = m.replace(regex, '');
  }

  return m.replace(/\s+/g, ' ').trim();
}

// Extrai palavras-chave do modelo para busca flexível
function palavrasChave(modelo) {
  const n = normalize(modelo);
  return n.split(/\s+/).filter(w => w.length >= 2);
}

// Similaridade simples por tokens compartilhados
function scoreSimilaridade(modeloA, modeloB) {
  const a = normalize(modeloA);
  const b = normalize(modeloB);

  if (a === b) return 1.0;
  if (a.includes(b) || b.includes(a)) return 0.9;

  const tokensA = new Set(a.split(/\s+/));
  const tokensB = b.split(/\s+/);

  let hits = 0;
  for (const t of tokensB) {
    if (tokensA.has(t)) hits++;
  }

  // Bônus se os números de motor (1.0, 1.4, etc) batem
  const numA = (a.match(/\d+[.,]\d+/) || [''])[0];
  const numB = (b.match(/\d+[.,]\d+/) || [''])[0];
  const bonusNumero = (numA && numA === numB) ? 0.15 : 0;

  return tokensB.size > 0 ? (hits / tokensB.size) + bonusNumero : 0;
}

// Busca o melhor match na tabela veiculos_filtros
function buscarFiltro(dbFiltros, marca, modelo, ano) {
  if (!dbFiltros) return null;

  const marcaNorm = normalize(marca);
  const modeloNorm = normalize(modelo);
  const modeloLimpo = limpaModelo(modeloNorm, marcaNorm);
  const palavras = palavrasChave(modeloLimpo);

  // 1. Busca exata por marca + modelo + ano
  let row = dbFiltros.prepare(`
    SELECT * FROM veiculos_filtros
    WHERE marca = ? AND (
      modelo = ? OR modelo = ?
    )
    AND (ano_inicio IS NULL OR ano_inicio <= ?)
    AND (ano_fim IS NULL OR ano_fim >= ?)
    ORDER BY ano_inicio IS NOT NULL DESC, ano_fim IS NOT NULL DESC
    LIMIT 1
  `).get(marcaNorm, modeloNorm, modeloLimpo, ano, ano);

  if (row) return row;

  // 2. Fallback: busca por LIKE parcial
  if (palavras.length >= 2) {
    // Monta busca com as 2 primeiras palavras significativas
    const termo = `%${palavras.slice(0, 2).join('%')}%`;
    row = dbFiltros.prepare(`
      SELECT * FROM veiculos_filtros
      WHERE marca = ? AND modelo LIKE ?
      AND (ano_inicio IS NULL OR ano_inicio <= ?)
      AND (ano_fim IS NULL OR ano_fim >= ?)
      ORDER BY LENGTH(modelo) ASC
      LIMIT 5
    `).all(marcaNorm, termo, ano, ano);

    if (row && row.length > 0) {
      // Escolhe o de maior similaridade
      let best = row[0];
      let bestScore = 0;
      for (const r of row) {
        const score = scoreSimilaridade(modeloLimpo, r.modelo);
        if (score > bestScore) { bestScore = score; best = r; }
      }
      if (bestScore >= 0.4) return best;
    }
  }

  // 3. Busca por palavras soltas se tinha poucas palavras
  if (palavras.length >= 1) {
    const conditions = palavras.map(() => `modelo LIKE ?`).join(' OR ');
    const params = palavras.map(w => `%${w}%`);
    const rows = dbFiltros.prepare(`
      SELECT *, (${palavras.map(() => `CASE WHEN modelo LIKE ? THEN 1 ELSE 0 END`).join(' + ')}) AS score
      FROM veiculos_filtros
      WHERE marca = ? AND (${conditions})
      AND (ano_inicio IS NULL OR ano_inicio <= ?)
      AND (ano_fim IS NULL OR ano_fim >= ?)
      ORDER BY score DESC, LENGTH(modelo) ASC
      LIMIT 5
    `).all(...params.map(() => `%${modeloLimpo.split(/\s+/).filter(w => w.length >= 2)[0] || ''}%`), marcaNorm, ...params, ano, ano);

    // fallback silencioso
    for (const r of (rows || [])) {
      if (r.score >= 1) return r;
    }
  }

  return null;
}

// Busca no catálogo por código
function buscarProduto(dbCat, codigo) {
  if (!dbCat || !codigo) return null;
  return dbCat.prepare('SELECT * FROM produtos WHERE codigo = ?').get(codigo);
}

// Busca no catálogo por tipo e descrição
function buscarProdutosPorTipo(dbCat, tipo) {
  if (!dbCat || !tipo) return [];
  return dbCat.prepare(`
    SELECT * FROM produtos 
    WHERE tipo LIKE ? OR descricao_es LIKE ? OR descricao_en LIKE ?
    LIMIT 20
  `).all(`%${tipo}%`, `%${tipo}%`, `%${tipo}%`);
}

module.exports = {
  normalize,
  splitMarcaModelo,
  limpaModelo,
  palavrasChave,
  scoreSimilaridade,
  buscarFiltro,
  buscarProduto,
  buscarProdutosPorTipo,
};
