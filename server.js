require('dotenv').config();
// .env.local sobrescreve .env
const fs = require('fs');
const path = require('path');
const localEnv = path.join(__dirname, '.env.local');
if (fs.existsSync(localEnv)) {
  const lines = fs.readFileSync(localEnv, 'utf8').split('\n').filter(Boolean);
  for (const line of lines) {
    const [k, ...v] = line.split('=');
    if (k && v.length) process.env[k.trim()] = v.join('=').trim();
  }
}

const express = require('express');
const { DatabaseSync } = require('node:sqlite');
const { openOrCreate, initCache, initOleoSpecs, initFiltros, openCatalogo, initOleoCapacidade } = require('./src/database');
const { consultarPlaca, consultarFipe, consultarFipePorPlaca } = require('./src/api');
const { buscarFiltro } = require('./src/matching');
const rapidapid = require('./src/rapidapid');
const oleobrasil = require('./src/oleobrasil');
const oleocapacidade = require('./src/oleocapacidade');
const crossref = require('./src/crossref');
const { validarPlaca, normalizarPlaca, formatarPlaca } = require('./src/placa');
const ai = require('./src/ai');
const logger = require('./src/logger');
const { criarLimitadorIncoming } = require('./src/ratelimit');
const { estados: estadosProvedores } = require('./src/extcalls');

// ---------------------------------------------------------------------------
// Bancos
// ---------------------------------------------------------------------------
const { db: dbV } = openOrCreate('veiculos.db');
initCache(dbV);
initOleoSpecs(dbV);
initFiltros(dbV);
initOleoCapacidade(dbV);
const gtCarregadas = oleocapacidade.carregarCapacidades(dbV);
if (gtCarregadas) console.log(`⛽  Capacidades GT Oil (fabricante): ${gtCarregadas} veiculos verificados carregados`);
const dbCat = openCatalogo();

// Valida se um código sugerido pela IA realmente existe no catálogo
const validarCodigo = (cod) => {
  if (!cod || !dbCat) return null;
  const p = dbCat.prepare('SELECT codigo FROM produtos WHERE codigo = ?').get(String(cod).toUpperCase());
  return p ? p.codigo : null;
};

// Valida sanidade da capacidade de oleo (informacao CRITICA).
// Estima o teto plausivel a partir da cilindrada do motor extraida do modelo.
// Se estiver fora do esperado, zera a capacidade e emite aviso — nao apresentamos valor errado.
const validarOleo = (oleo, modeloPlaca) => {
  if (!oleo) return oleo;
  const m = String(modeloPlaca || '').toUpperCase().match(/(\d)[,.](\d)/);
  const disp = m ? parseFloat(m[1] + '.' + m[2]) : null;
  // teto por cilindrada quando known; p/ deslocamento desconhecido usamos
  // teto conservador de carro de passeio (6,0L) p/ nao exibir valor absurdo (ex: 7L).
  const teto = disp ? (2.5 + disp * 2.0 + 1.5) : 6.0;
  const piso = 2.0;
  if (typeof oleo.capacityL === 'number') {
    if (oleo.capacityL < piso || oleo.capacityL > teto) {
      oleo.capacityL = null;
      oleo.aviso_capacidade = 'Capacidade informada pela fonte externa esta fora do esperado para este motor — CONFIRA O MANUAL.';
    }
  }
  return oleo;
};

// Normaliza o modelo para CHAVE de persistência (sem espaços/speciais) —
// garante que "VW/CROSSFOX GII" e "VW/CROSS FOX GII" caiam na mesma chave.
const chaveModelo = (s) =>
  String(s || '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Z0-9]/g, '').trim();

// (1) Base aprendida: resoluções de consultas anteriores, persistidas em veiculos_filtros.
// É o conhecimento permanente do sistema — sobrevive a limpezas de cache e é reutilizado
// por qualquer placa do mesmo modelo (não依赖于 o catálogo nem APIs externas).
const buscarFiltroAprendido = (marca, modelo, ano) => {
  const searchMarca = String(marca).toUpperCase();
  const aliasRow = dbV.prepare('SELECT fabricante FROM brand_aliases WHERE alias = ?').get(searchMarca);
  const catalogMarca = aliasRow ? aliasRow.fabricante : searchMarca;
  const rows = dbV.prepare(`
    SELECT * FROM veiculos_filtros
    WHERE marca = ? AND modelo = ?
      AND (ano_inicio IS NULL OR ano_inicio <= ?)
      AND (ano_fim IS NULL OR ano_fim >= ?)
    ORDER BY
      CASE fonte WHEN 'manual' THEN 0 WHEN 'catalogo' THEN 1 ELSE 2 END,
      ano_inicio IS NOT NULL DESC, ano_fim IS NOT NULL DESC
    LIMIT 1
  `).all(catalogMarca, chaveModelo(modelo), ano, ano);
  return rows[0] || null;
};

// (3) Grava o que foi resolvido de volta na base aprendida (persistente no BD).
const salvarFiltroAprendido = (fe, modeloChave) => {
  if (!fe || !fe.filtros) return;
  const f = fe.filtros;
  const tem = f.oleo?.codigo || f.ar_motor?.codigo || f.combustivel?.codigo || f.ar_cabine?.codigo;
  if (!tem) return;
  const marca = String(fe.fabricante || '').toUpperCase();
  dbV.prepare(`
    INSERT INTO veiculos_filtros
      (marca, modelo, ano_inicio, ano_fim, motor,
       codigo_filtro_oleo, codigo_filtro_ar, codigo_filtro_combustivel, codigo_filtro_cabine, codigo_filtro_oleo_cambio,
       observacao, fonte, atualizado_em)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'catalogo', datetime('now','localtime'))
    ON CONFLICT(marca, modelo, ano_inicio, ano_fim, motor) DO UPDATE SET
      codigo_filtro_oleo=excluded.codigo_filtro_oleo,
      codigo_filtro_ar=excluded.codigo_filtro_ar,
      codigo_filtro_combustivel=excluded.codigo_filtro_combustivel,
      codigo_filtro_cabine=excluded.codigo_filtro_cabine,
      codigo_filtro_oleo_cambio=excluded.codigo_filtro_oleo_cambio,
      observacao=excluded.observacao, fonte='catalogo', atualizado_em=datetime('now','localtime')
  `).run(
    marca, modeloChave,
    fe.ano_inicio ?? null, fe.ano_fim ?? null, fe.motor || null,
    f.oleo?.codigo || null, f.ar_motor?.codigo || null, f.combustivel?.codigo || null, f.ar_cabine?.codigo || null, f.transmissao?.codigo || null,
    fe.aplicacao_display || null
  );
};

// Prepara statements de cache (uma vez só)
const stmtCacheGet = dbV.prepare('SELECT * FROM veiculos_cache WHERE placa = ?');
const stmtCacheTouch = dbV.prepare(`UPDATE veiculos_cache SET atualizado_em = datetime('now','localtime') WHERE placa = ?`);
const stmtCacheSet = dbV.prepare(`
  INSERT OR REPLACE INTO veiculos_cache
    (placa, marca, modelo, ano_modelo, ano_fabricacao, cor, chassi,
     codigo_fipe, valor_fipe, mes_referencia,
     filtro_encontrado,
     codigo_filtro_oleo, codigo_filtro_ar,
     codigo_filtro_combustivel, codigo_filtro_cabine,
     dados_brutos, dados_ia, motor,
     consultado_em, atualizado_em)
  VALUES (?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?,
          ?,
          ?, ?,
          ?, ?,
          ?, ?, ?,
          datetime('now','localtime'), datetime('now','localtime'))
`);
const stmtCacheList = dbV.prepare(
  'SELECT placa, marca, modelo, ano_modelo, filtro_encontrado, consultado_em FROM veiculos_cache ORDER BY consultado_em DESC LIMIT 100'
);
// Invalidação seletiva (Fase 4): por placa ou total — além do clear-cache geral.
const stmtCacheDelete = dbV.prepare('DELETE FROM veiculos_cache WHERE placa = ?');
const stmtCacheClearAll = dbV.prepare('DELETE FROM veiculos_cache');

// Stats
const stmtCacheCount = dbV.prepare('SELECT COUNT(*) as c FROM veiculos_cache');
const stmtFiltroCount = dbV.prepare('SELECT COUNT(*) as c FROM veiculos_filtros');
const stmtProdCount = dbCat ? dbCat.prepare('SELECT COUNT(*) as c FROM produtos') : null;

// ---------------------------------------------------------------------------
// Express
// ---------------------------------------------------------------------------
const app = express();
app.use(express.json());
app.use(express.static('public'));

// ── Rate limiting de entrada (Fase 4) ──────────────────────────────────
// Janela deslizante por IP. Rotas de leitura pesadas respeitam isto;
// o ponto de entrada HTML (GET /) e o health check (GET /health) são
// isentos para não travar UI nem monitoramento.
const limitadorEntrada = criarLimitadorIncoming({ janelaMs: 60000, max: 200 });
app.use((req, res, next) => {
  if (req.method === 'GET' && (req.path === '/' || req.path === '/health')) return next();
  const ip = req.ip || req.socket.remoteAddress || 'desconhecido';
  const r = limitadorEntrada.permitido(ip);
  if (!r.ok) {
    res.set('Retry-After', String(Math.ceil(r.retryAposMs / 1000)));
    return res.status(429).json({ erro: 'Muitas requisições. Tente novamente em alguns segundos.', retryAposMs: r.retryAposMs });
  }
  next();
});

// ── Controle de acesso às rotas de escrita (Fase 5) ─────────────────────
// As rotas de escrita alimentam a fonte de verdade do matching; um cadastro
// errado se propaga silenciosamente. Modelo: token local via .env.
//   - NOVOMEC_WRITE_TOKEN definido  → exige header X-Novomec-Token igual.
//   - NOVOMEC_WRITE_TOKEN ausente   → escrita liberada (modo oficina confiada),
//     registrando aviso para tornar a decisão visível.
let _avisouEscritaAberta = false;
function exigirTokenEscrita(req, res, next) {
  const esperado = process.env.NOVOMEC_WRITE_TOKEN;
  if (!esperado) {
    if (!_avisouEscritaAberta) {
      logger.warn('escrita_sem_token', { rota: req.path, motivo: 'NOVOMEC_WRITE_TOKEN nao configurado — escrita liberada (modo oficina)' });
      _avisouEscritaAberta = true;
    }
    return next();
  }
  const recebido = req.get('X-Novomec-Token');
  if (recebido !== esperado) {
    logger.warn('escrita_negada', { rota: req.path, motivo: 'token ausente ou invalido' });
    return res.status(401).json({ erro: 'Não autorizado: token de escrita ausente ou inválido' });
  }
  next();
}

// ---------------------------------------------------------------------------
// GET /consulta/:placa  ← rota única, IA-native
// ---------------------------------------------------------------------------
app.get('/consulta/:placa', async (req, res) => {
  try {
    const placa = normalizarPlaca(req.params.placa);
    const vPlaca = validarPlaca(placa);
    if (!vPlaca.valido) {
      return res.status(400).json({ erro: 'Placa inválida — use formato ABC1234 (antiga) ou ABC1D23 (Mercosul)' });
    }

    // ── 1. Cache ─────────────────────────────────────────────────────
    const cached = stmtCacheGet.get(placa);
    if (cached) {
      stmtCacheTouch.run(placa);
      const cachedData = (() => {
        try { return JSON.parse(cached.dados_ia); } catch { return {}; }
      })();
      // Add aplicacao_display if missing from cached data
      let f = cachedData.filtros || null;
      if (f && !f.aplicacao_display && f.fabricante) {
        f.aplicacao_display = (cached.marca + ' (' + f.fabricante + ') ' + f.aplicacao + ' ' + (f.versao || '')).trim() + ' | Motor: ' + f.motor + ' | ' + (f.ano_inicio || '') + '-' + (f.ano_fim || '');
      }
      // Also forward ComplementoAplicacao3_1 if we have it
      if (f && !f.versao && f.complemento31) { f.versao = f.complemento31; }
      return res.json({
        fonte: 'cache',
        placa: cached.placa,
        marca: cached.marca,
        modelo: cached.modelo,
        motor: cached.motor || null,
        ano_modelo: cached.ano_modelo,
        ano_fabricacao: cached.ano_fabricacao,
        cor: cached.cor,
        chassi: cached.chassi,
        filtro_encontrado: cached.filtro_encontrado ? true : false,
        filtros: f,
        lubrificantes: cachedData.lubrificantes || null,
        ia: cachedData.ia || null,
      });
    }

    // ── 2. API de placa ──────────────────────────────────────────────
    let dadosPlaca;
    try {
      dadosPlaca = await consultarPlaca(placa);
    } catch (err) {
      return res.status(502).json({ erro: `API de placa indisponível: ${err.message}` });
    }
    if (!dadosPlaca) {
      return res.status(404).json({ erro: 'Placa não encontrada' });
    }

    // ── 2b. FIPE: fonte REAL para o motor (nunca o texto do catálogo) ──
    let fipe = null;
    if (!dadosPlaca.motor) {
      fipe = await consultarFipe(dadosPlaca.marca, dadosPlaca.modelo, dadosPlaca.ano_modelo || dadosPlaca.ano).catch(() => null);
      if (fipe && fipe.fipe_encontrado) {
        if (fipe.combustivel && !dadosPlaca.combustivel) dadosPlaca.combustivel = fipe.combustivel;
        if (!dadosPlaca.motor && fipe.nome_fipe) dadosPlaca.motor = fipe.nome_fipe;
      }
    }

    // ── 3. Busca filtros ─────────────────────────────────────────────
    // Prioridade: (1) base aprendida persistente (veiculos_filtros — sobrevive a cache),
    // (2) catálogo (aplicacoes) com matching flexível + fallback de aplicação similar,
    // (3) IA (mais abaixo) preenche lacunas. Tudo resolvido é gravado de volta na base.
    let filtrosEncontrados = null;
    const marcaPlaca = dadosPlaca.marca || '';
    const modeloPlaca = dadosPlaca.modelo || '';
    const anoPlaca = dadosPlaca.ano_modelo || dadosPlaca.ano || '';
    const modeloStr = (dadosPlaca.modelo || '') + ' ' + (dadosPlaca.ano_modelo || '');
    const anoNum = parseInt(String(anoPlaca).replace(/[^0-9]/g, '').slice(0, 4)) || 0;
    const modeloChave = chaveModelo(modeloPlaca);

    // (1) Base aprendida — resoluções de consultas anteriores, persistidas no BD
    // (veiculos_filtros). É o conhecimento permanente do sistema: tem PRIORIDADE sobre
    // o catálogo, então um carro resolvido uma vez fica determinístico e não repete erros.
    const aprendido = buscarFiltroAprendido(marcaPlaca, modeloPlaca, anoNum);
    if (aprendido) {
      logger.fallback({ etapa: 'filtros', de: 'consulta', para: 'base_aprendida', placa, motivo: 'resolucao_persistida_encontrada' });
      filtrosEncontrados = {
        fabricante: aprendido.marca,
        aplicacao: aprendido.modelo && String(aprendido.modelo).includes('/') ? aprendido.modelo : (marcaPlaca + ' ' + modeloPlaca),
        versao: aprendido.observacao || '',
        motor: aprendido.motor || null,
        ano_inicio: aprendido.ano_inicio,
        ano_fim: aprendido.ano_fim,
        combustivel: null,
        aplicacao_display: (marcaPlaca + ' (' + aprendido.marca + ') ' + (aprendido.observacao || modeloPlaca) + ' | Motor: ' + (aprendido.motor || '') + ' | ' + (aprendido.ano_inicio || '') + '-' + (aprendido.ano_fim || '')),
        base_aprendida: true,
        filtros: {
          ar_cabine: aprendido.codigo_filtro_cabine ? { codigo: aprendido.codigo_filtro_cabine } : null,
          ar_motor: aprendido.codigo_filtro_ar ? { codigo: aprendido.codigo_filtro_ar } : null,
          oleo: aprendido.codigo_filtro_oleo ? { codigo: aprendido.codigo_filtro_oleo } : null,
          combustivel: aprendido.codigo_filtro_combustivel ? { codigo: aprendido.codigo_filtro_combustivel } : null,
          combustivel2: null,
          transmissao: aprendido.codigo_filtro_oleo_cambio ? { codigo: aprendido.codigo_filtro_oleo_cambio } : null,
          cambio_auto: null,
        },
      };
    }

    // Catálogo é a fonte primária quando não há base aprendida; TUDO que se resolve
    // é persistido em veiculos_filtros (3c), que sobrevive a limpezas de cache.
    if (!filtrosEncontrados) {

    // Match by brand (with alias lookup) + individual model words
    const searchMarca = marcaPlaca.toUpperCase();
    const searchModelo = modeloPlaca.toUpperCase();

    // Look up brand alias in catalog (e.g., CHEVROLET -> GENERAL MOTORS, GM -> GENERAL MOTORS)
    const aliasRow = dbV.prepare('SELECT fabricante FROM brand_aliases WHERE alias = ?').get(searchMarca);
    const catalogMarca = aliasRow ? aliasRow.fabricante : searchMarca;

    // Tokens de marca (e todos os seus aliases) que NAO devem ser exigidos no search_text,
    // pois ja sao cobertos pela busca de marca. Evita exigir "GM" quando o catalogo usa "GENERAL MOTORS".
    const aliasFabricante = dbV.prepare('SELECT alias FROM brand_aliases WHERE fabricante = ?').all(catalogMarca);
    const marcaTokens = new Set([searchMarca, catalogMarca, ...aliasFabricante.map(r => r.alias)].map(s => String(s).toUpperCase()));

    let searchWords = searchModelo.replace(/[\/\-]/g, ' ').replace(/[^A-Z0-9\s]/g, '').split(/\s+/).filter(Boolean);
    searchWords = searchWords.filter(w => !marcaTokens.has(w));

    // Build dynamic WHERE clause: marca obrigatoria + pelo menos uma palavra do modelo (OR),
    // para tolerar trims/versoes ausentes no catalogo (ex: "COMFORT").
    const whereParts = [];
    const whereParams = [];
    if (catalogMarca !== searchMarca) {
      whereParts.push("(search_text LIKE ? OR search_text LIKE ?)");
      whereParams.push('%' + searchMarca + '%', '%' + catalogMarca + '%');
    } else {
      whereParts.push("search_text LIKE ?");
      whereParams.push('%' + searchMarca + '%');
    }
    if (searchWords.length > 0) {
      // REPLACE remove espaços p/ casar "CROSSFOX" (placa) com "CROSS FOX" (catálogo)
      const orParts = searchWords.map(() => "REPLACE(search_text, ' ', '') LIKE ?");
      whereParams.push(...searchWords.map(w => '%' + w + '%'));
      whereParts.push('(' + orParts.join(' OR ') + ')');
    }

    // Priority ranking: more word matches = better
    const rankParts = [];
    const rankParams = [];
    for (const w of searchWords) {
      rankParts.push("CASE WHEN REPLACE(search_text, ' ', '') LIKE ? THEN 1 ELSE 0 END");
      rankParams.push('%' + w + '%');
    }
    
    // Year proximity ranking
    const anoSearch = parseInt(String(anoPlaca).replace(/[^0-9]/g, '').slice(0, 4)) || 0;
    
    const rankExpr = rankParts.length ? `(${rankParts.join('+')})` : '0';
    const apps = dbV.prepare(`
      SELECT *, ${rankExpr} as word_matches
      FROM aplicacoes
      WHERE ${whereParts.join(' AND ')}
      ORDER BY
        word_matches DESC,
        CASE WHEN CAST(AnoInicial AS INTEGER) <= ? AND (AnoFinal = '>' OR CAST(AnoFinal AS INTEGER) >= ?) THEN 0 ELSE 1 END,
        ABS(CASE WHEN CAST(AnoInicial AS INTEGER) > 0 THEN CAST(AnoInicial AS INTEGER) ELSE 0 END - ?),
        AnoInicial DESC
      LIMIT 10
    `).all(...rankParams, ...whereParams, anoSearch, anoSearch, anoSearch);

    if (apps && apps.length > 0) {
      // Pick first result that has at least one filter code
      let a = apps.find(r => r.FiltroLub1 || r.FiltroAr1 || r.FiltroComb1);
      // Fallback genérico: se a aplicação casada NÃO tem códigos, busca uma
      // aplicação SIMILAR da MESMA marca/família que TENHA códigos
      // (ex: "CrossFox" sem código -> "Cross Fox" com código). Genérico p/ qlq variante.
      let similarUsado = false;
      if (!a && searchWords.filter(w => w.length >= 3).length > 0) {
        const root = searchWords.filter(w => w.length >= 3)[0];
        const sim = dbV.prepare(`
          SELECT * FROM aplicacoes
          WHERE search_text LIKE ? AND REPLACE(search_text, ' ', '') LIKE ?
            AND (FiltroLub1 IS NOT NULL OR FiltroAr1 IS NOT NULL OR FiltroComb1 IS NOT NULL)
          ORDER BY ABS(CASE WHEN CAST(AnoInicial AS INTEGER) > 0 THEN CAST(AnoInicial AS INTEGER) ELSE 0 END - ?), AnoInicial DESC
          LIMIT 1
        `).get('%' + searchMarca + '%', '%' + root + '%', anoSearch);
        if (sim) { a = sim; similarUsado = true; }
      }
      if (!a) a = apps[0]; // fallback to top ranked even if no filters
      logger.fallback({ etapa: 'filtros', de: 'consulta', para: 'catalogo_local', placa, motivo: similarUsado ? 'aplicacao_similar' : 'aplicacao_casada' });
      filtrosEncontrados = {
        fabricante: a.DescricaoFabricante,
        aplicacao: a.DescricaoAplicacao,
        versao: a.Versao,
        motor: a.Motor,
        ano_inicio: a.AnoInicial,
        ano_fim: a.AnoFinal,
        combustivel: a.Combustivel,
        origem: 'catalogo_local',
        nivel_confianca: 'alta',
        match_score: 95,
        aplicacao_display: (marcaPlaca + ' (' + a.DescricaoFabricante + ') ' + a.DescricaoAplicacao + ' ' + (a.Versao || a.ComplementoAplicacao3_1 || '')).trim() + ' | Motor: ' + a.Motor + ' | ' + (a.AnoInicial || '') + '-' + (a.AnoFinal || ''),
        filtros: {
          ar_cabine: a.FiltroArCabine ? { codigo: a.FiltroArCabine } : null,
          ar_motor: a.FiltroAr1 ? { codigo: a.FiltroAr1 } : null,
          oleo: a.FiltroLub1 ? { codigo: a.FiltroLub1 } : null,
          combustivel: a.FiltroComb1 ? { codigo: a.FiltroComb1 } : null,
          combustivel2: a.FiltroComb2 ? { codigo: a.FiltroComb2 } : null,
          transmissao: a.FiltroTransmissao ? { codigo: a.FiltroTransmissao } : null,
          cambio_auto: a.FiltroCambioAuto ? { codigo: a.FiltroCambioAuto } : null,
        }
      };

      if (similarUsado) {
        filtrosEncontrados.similar = true;
        filtrosEncontrados.nivel_confianca = 'media';
        filtrosEncontrados.match_score = 70;
        filtrosEncontrados.aplicacao_display += ' (aplicação similar — verificar compatibilidade)';
      }
    }
    } // fecha if (!filtrosEncontrados) — catálogo só roda se não veio da base aprendida

    // ── 3b. Fallback de base aprendida (persistente no BD) ────────
    // Se o catálogo não achou códigos, tenta dados resolvidos de consultas anteriores.
    const temCodigos = filtrosEncontrados && Object.values(filtrosEncontrados.filtros).some(f => f && f.codigo);
    if (!temCodigos) {
      const aprendido = buscarFiltroAprendido(marcaPlaca, modeloPlaca, anoNum);
      if (aprendido) {
        logger.fallback({ etapa: 'filtros', de: 'catalogo_local', para: 'base_aprendida', placa, motivo: 'catalogo_sem_codigos' });
        filtrosEncontrados = {
          fabricante: aprendido.marca,
          aplicacao: aprendido.modelo && String(aprendido.modelo).includes('/') ? aprendido.modelo : (marcaPlaca + ' ' + modeloPlaca),
          versao: aprendido.observacao || '',
          motor: aprendido.motor || null,
          ano_inicio: aprendido.ano_inicio,
          ano_fim: aprendido.ano_fim,
          combustivel: null,
          aplicacao_display: (marcaPlaca + ' (' + aprendido.marca + ') ' + (aprendido.observacao || modeloPlaca) + ' | Motor: ' + (aprendido.motor || '') + ' | ' + (aprendido.ano_inicio || '') + '-' + (aprendido.ano_fim || '')),
          base_aprendida: true,
          origem: 'base_aprendida',
          nivel_confianca: 'alta',
          match_score: 90,
          filtros: {
            ar_cabine: aprendido.codigo_filtro_cabine ? { codigo: aprendido.codigo_filtro_cabine } : null,
            ar_motor: aprendido.codigo_filtro_ar ? { codigo: aprendido.codigo_filtro_ar } : null,
            oleo: aprendido.codigo_filtro_oleo ? { codigo: aprendido.codigo_filtro_oleo } : null,
            combustivel: aprendido.codigo_filtro_combustivel ? { codigo: aprendido.codigo_filtro_combustivel } : null,
            combustivel2: null,
            transmissao: aprendido.codigo_filtro_oleo_cambio ? { codigo: aprendido.codigo_filtro_oleo_cambio } : null,
            cambio_auto: null,
          },
        };
      }
    }

    // ── 3c. Persiste a resolução na base aprendida (sobrevive a limpezas de cache) ──
    if (temCodigos && filtrosEncontrados) {
      salvarFiltroAprendido(filtrosEncontrados, modeloChave);
    }

    // Enriquecimento (nomes de produto no catalogo + equivalentes de outras marcas).
    // Roda UMA vez para qualquer resolução (catálogo OU base aprendida), pois agora
    // o catálogo pode ter sido pulado quando veio da base aprendida.
    if (filtrosEncontrados && filtrosEncontrados.filtros) {
      if (dbCat) {
        const getProd = dbCat.prepare('SELECT * FROM produtos WHERE codigo = ?');
        for (const [key, f] of Object.entries(filtrosEncontrados.filtros)) {
          if (f && f.codigo) {
            const prod = getProd.get(f.codigo);
            if (prod) {
              f.nome = prod.descricao_es || prod.descricao_en || '';
              f.tipo = prod.tipo || '';
              f.dimensoes = prod.dimensoes || '';
            }
          }
        }
      }
      for (const [key, f] of Object.entries(filtrosEncontrados.filtros)) {
        if (f && f.codigo) {
          const eq = await crossref.buscarEquivalentes(f.codigo);
          if (Object.keys(eq).length > 0) {
            f.equivalentes = eq;
          }
        }
      }
    }

    // ── 4. Lubrificantes (DB local CURADO primeiro, Rapidapid fallback NAO VERIFICADO) ────
    let lubrificantes = null;

    // Check local DB first (fonte curada pela oficina)
    const localOleo = dbV.prepare(`
      SELECT * FROM oleo_specs
      WHERE veiculo_marca = ? AND (veiculo_modelo = ? OR veiculo_modelo IS NULL)
      ORDER BY veiculo_ano_inicio DESC LIMIT 1
    `).get(marcaPlaca, modeloPlaca);

    if (localOleo) {
      logger.fallback({ etapa: 'oleo', de: 'consulta', para: 'catalogo_local', placa, motivo: 'especificacao_curada_encontrada' });
      const curado = localOleo.verificado === 1;
      lubrificantes = {
        oleo: {
          viscosity: localOleo.viscosidade,
          capacityL: localOleo.capacidade_litros ? Math.round(localOleo.capacidade_litros * 10) / 10 : null,
          certification: localOleo.certificacao,
          verificado: curado,
          fonte: curado ? 'catalogo local (curado)' : 'rapidapid (NAO VERIFICADO - conferir manual)',
        }
      };
      validarOleo(lubrificantes.oleo, modeloPlaca);
    }

    // Tier 2: base nacional brasileira (IA) — carros Flex nacionais que APIs gringas nao tem.
    // Sempre NAO VERIFICADO: e' baseline gerado por IA, deve ser confirmado com manual OEM.
    if (!lubrificantes) {
      logger.fallback({ etapa: 'oleo', de: 'catalogo_local', para: 'oleo_brasil', placa, motivo: 'sem_especificacao_curada' });
      const ob = oleobrasil.consultarOleoBrasil(marcaPlaca, modeloPlaca, anoPlaca, (filtrosEncontrados && filtrosEncontrados.motor) || '');
      if (ob) {
        lubrificantes = {
          oleo: {
            viscosity: ob.viscosidade,
            capacityL: ob.capacidade_litros,
            certification: ob.certificacao,
            verificado: false,
            fonte: ob.fonte,
            motorizacao: ob.motorizacao || null,
          }
        };
        validarOleo(lubrificantes.oleo, modeloPlaca);
      }
    }

    // Fallback: Rapidapid API — dado EXTERNO, tratado como NAO VERIFICADO
    if (!lubrificantes && (process.env.X_RAPIDAPI_KEY || process.env.RAPIDAPID_API_KEY)) {
      logger.fallback({ etapa: 'oleo', de: 'oleo_brasil', para: 'rapidapid', placa, motivo: 'baseline_ia_indisponivel' });
      const rapid = await rapidapid.consultarLubrificantes(marcaPlaca, modeloPlaca, anoPlaca);
      if (rapid && rapid.oleo) {
        lubrificantes = rapid;
        if (lubrificantes.oleo && lubrificantes.oleo.capacityL) {
          lubrificantes.oleo.capacityL = Math.round(lubrificantes.oleo.capacityL * 10) / 10;
        }
        lubrificantes.oleo.verificado = false;
        lubrificantes.oleo.fonte = 'rapidapid (NAO VERIFICADO - conferir manual)';
        validarOleo(lubrificantes.oleo, modeloPlaca);
        // NÃO gravamos no oleo_specs: base local deve permanecer apenas curada (manual).
      }
    }

    // ── 4b. Curadoria por IA (OpenRouter) ─────────────────────────────
    // Atua em TODA consulta: normaliza, consolida e preenche lacunas.
    let catalogoCtx = [];
    if (dbCat) {
      if (filtrosEncontrados && filtrosEncontrados.filtros) {
        const getProd = dbCat.prepare('SELECT codigo, tipo, descricao_es FROM produtos WHERE codigo = ?');
        for (const k in filtrosEncontrados.filtros) {
          const c = filtrosEncontrados.filtros[k] && filtrosEncontrados.filtros[k].codigo;
          if (c) { const p = getProd.get(c); if (p) catalogoCtx.push(p); }
        }
      }
      if (catalogoCtx.length === 0) {
        catalogoCtx = dbCat.prepare('SELECT codigo, tipo, descricao_es FROM produtos WHERE descricao_es LIKE ? LIMIT 20').all('%' + marcaPlaca + '%');
      }
    }
    const filtrosManuais = dbV.prepare('SELECT * FROM veiculos_filtros WHERE marca = ? AND modelo = ?').all(marcaPlaca, modeloPlaca);

    let aiResult = null;
    try {
      aiResult = await ai.perguntar(placa, dadosPlaca, fipe, catalogoCtx, filtrosManuais, filtrosEncontrados);
    } catch (e) {
      console.error('Falha ao chamar IA:', e.message);
    }

    // Consolidação: a IA preenche filtros que o catálogo não achou (validando no catálogo)
    if (aiResult && aiResult.filtros_sugeridos) {
      const sugs = aiResult.filtros_sugeridos;
      const mapa = { oleo: 'oleo', ar: 'ar_motor', combustivel: 'combustivel', cabine: 'ar_cabine' };
      if (!filtrosEncontrados) filtrosEncontrados = { filtros: {} };
      for (const chave in mapa) {
        const campo = mapa[chave];
        const s = sugs[chave];
        if (s && s.codigo) {
          const valido = validarCodigo(s.codigo);
          if (valido && (!filtrosEncontrados.filtros[campo] || !filtrosEncontrados.filtros[campo].codigo)) {
            filtrosEncontrados.filtros[campo] = {
              codigo: valido,
              ia_sugerido: true,
              confianca: s.confianca || null,
              justificativa: s.justificativa || null,
            };
          }
        }
      }
    }

    // ── 4c. Viscosidade + Capacidade VERIFICADAS do fabricante ────────
    // Override de estimativas: são dados de seguranca; quando o fabricante
    // (GT Oil mar/2024 p/ capacidade; Maxon Oil p/ viscosidade+capacidade)
    // confere, prevalecem sobre AI/API.
    {
      const cap = oleocapacidade.consultarCapacidade(
        dbV, marcaPlaca, modeloPlaca, anoPlaca,
        (filtrosEncontrados && filtrosEncontrados.motor) || dadosPlaca.motor || ''
      );
      if (cap) {
        if (!lubrificantes) lubrificantes = { oleo: {} };
        if (!lubrificantes.oleo) lubrificantes.oleo = {};
        lubrificantes.oleo.capacityL = cap.capacidade_litros;
        lubrificantes.oleo.capacidade_verificada = true;
        lubrificantes.oleo.verificado = true;
        if (cap.viscosidade) {
          lubrificantes.oleo.viscosity = cap.viscosidade;
          lubrificantes.oleo.viscosidade_verificada = true;
        }
        const partes = [`capacidade: ${cap.fonte}`];
        if (cap.viscosidade) partes.push(`viscosidade: ${cap.viscosidade}`);
        if (cap.certificacao) partes.push(`linha: ${cap.certificacao}`);
        const prefixo = lubrificantes.oleo.fonte ? lubrificantes.oleo.fonte + ' | ' : '';
        lubrificantes.oleo.fonte = prefixo + partes.join(' | ');
        delete lubrificantes.oleo.aviso_capacidade;
      }
    }

    // ── 5. Monta resultado ───────────────────────────────────────────
    const filtroEncontrado = !!(filtrosEncontrados && filtrosEncontrados.filtros &&
      Object.values(filtrosEncontrados.filtros).some(f => f && f.codigo));
    const resultado = {
      placa,
      placa_mercosul: dadosPlaca.placa_mercosul || null,
      marca: marcaPlaca,
      modelo: dadosPlaca.modelo || (filtrosEncontrados && filtrosEncontrados.aplicacao) || '',
      motor: dadosPlaca.motor || (filtrosEncontrados && filtrosEncontrados.motor) || null,
      ano_modelo: dadosPlaca.ano_modelo || dadosPlaca.ano || (filtrosEncontrados && filtrosEncontrados.ano_inicio) || null,
      ano_fabricacao: dadosPlaca.ano_fabricacao || null,
      cor: dadosPlaca.cor || null,
      chassi: dadosPlaca.chassi || null,
      filtro_encontrado: filtroEncontrado,
      filtros: filtrosEncontrados,
      lubrificantes,
      ia: aiResult,
    };

    // ── 5b. Proveniência (Fase 3): toda resposta carrega a origem de cada campo,
    // distinguindo claramente dado verificado de dado sugerido/incerto. ──
    resultado.proveniencia = {
      veiculo: 'api_placa',
      filtros: filtrosEncontrados ? {
        origem: filtrosEncontrados.origem || (filtrosEncontrados.base_aprendida ? 'base_aprendida' : 'catalogo_local'),
        nivel_confianca: filtrosEncontrados.nivel_confianca || 'alta',
        match_score: filtrosEncontrados.match_score || null,
        verificado: true,
      } : null,
      oleo: (lubrificantes && lubrificantes.oleo) ? {
        verificado: !!lubrificantes.oleo.verificado,
        fonte: lubrificantes.oleo.fonte || null,
      } : { verificado: false, fonte: null },
      ia: aiResult ? 'ia_sugerido' : null,
    };

    // ── 6. Salva no cache ────────────────────────────────────────────
    stmtCacheSet.run(
      placa,
      resultado.marca,
      resultado.modelo,
      resultado.ano_modelo,
      resultado.ano_fabricacao,
      resultado.cor,
      resultado.chassi,
      null, null, null,
      filtroEncontrado ? 1 : 0,
      filtrosEncontrados?.filtros?.oleo?.codigo || null,
      filtrosEncontrados?.filtros?.ar_motor?.codigo || null,
      filtrosEncontrados?.filtros?.combustivel?.codigo || null,
      filtrosEncontrados?.filtros?.ar_cabine?.codigo || null,
      JSON.stringify(dadosPlaca),
      JSON.stringify({ filtros: filtrosEncontrados, lubrificantes, ia: aiResult }),
      resultado.motor,
    );

    return res.json({ fonte: 'api', ...resultado });

  } catch (err) {
    console.error('Erro na consulta:', err);
    return res.status(500).json({ erro: `Erro interno: ${err.message}` });
  }
});

// ---------------------------------------------------------------------------
// Rotas auxiliares
// ---------------------------------------------------------------------------

// Produto por código
app.get('/produtos/:codigo', (req, res) => {
  if (!dbCat) return res.status(503).json({ erro: 'Catálogo não disponível' });
  const p = dbCat.prepare('SELECT * FROM produtos WHERE codigo = ?').get(req.params.codigo.toUpperCase());
  if (!p) return res.status(404).json({ erro: 'Produto não encontrado' });
  res.json(p);
});

// Busca produtos no catálogo
app.get('/produtos', (req, res) => {
  if (!dbCat) return res.status(503).json({ erro: 'Catálogo não disponível' });
  const q = req.query.q || '';
  const rows = dbCat.prepare(`
    SELECT codigo, tipo, dimensoes, descricao_es, descricao_en, ean
    FROM produtos
    WHERE codigo LIKE ? OR tipo LIKE ? OR descricao_es LIKE ? OR descricao_en LIKE ?
    ORDER BY codigo LIMIT 50
  `).all(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  res.json(rows);
});

// Lista cache
app.get('/cache', (req, res) => res.json(stmtCacheList.all()));

// Estado dos provedores externos (observabilidade do rate limit / circuit breaker)
app.get('/provedores', (req, res) => res.json(estadosProvedores()));

// Invalidação seletiva de cache por placa
app.delete('/cache/:placa', exigirTokenEscrita, (req, res) => {
  const p = normalizarPlaca(req.params.placa);
  if (!validarPlaca(p).valido) return res.status(400).json({ erro: 'placa inválida' });
  const r = stmtCacheDelete.run(p);
  logger.cache({ acao: 'invalidar_placa', placa: p });
  res.json({ ok: true, placa: p, removidos: r.changes });
});

// Limpeza total do cache (clear-cache)
app.delete('/cache', exigirTokenEscrita, (req, res) => {
  const r = stmtCacheClearAll.run();
  logger.cache({ acao: 'limpar_tudo' });
  res.json({ ok: true, removidos: r.changes });
});

// Cadastra associação veículo → filtro
app.post('/filtros', exigirTokenEscrita, (req, res) => {
  const { marca, modelo, ano_inicio, ano_fim, motor,
          codigo_filtro_oleo, codigo_filtro_ar,
          codigo_filtro_combustivel, codigo_filtro_cabine,
          codigo_filtro_oleo_cambio, observacao } = req.body;
  if (!marca || !modelo) return res.status(400).json({ erro: 'marca e modelo obrigatórios' });
  try {
    dbV.prepare(`
      INSERT INTO veiculos_filtros
        (marca, modelo, ano_inicio, ano_fim, motor,
         codigo_filtro_oleo, codigo_filtro_ar,
         codigo_filtro_combustivel, codigo_filtro_cabine,
         codigo_filtro_oleo_cambio, observacao, fonte)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      require('./src/matching').normalize(marca),
      require('./src/matching').normalize(modelo),
      ano_inicio || null, ano_fim || null, motor || null,
      codigo_filtro_oleo || null, codigo_filtro_ar || null,
      codigo_filtro_combustivel || null, codigo_filtro_cabine || null,
      codigo_filtro_oleo_cambio || null, observacao || null,
      req.body.fonte || 'manual',
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ erro: err.message });
  }
});

// Cadastra especificação de óleo para um veículo
app.post('/oleo-specs', exigirTokenEscrita, (req, res) => {
  const { marca, modelo, motor, ano_inicio, ano_fim, viscosidade, capacidade_litros, certificacao } = req.body;
  if (!marca) return res.status(400).json({ erro: 'marca obrigatória' });
  try {
    dbV.prepare(`
      INSERT OR REPLACE INTO oleo_specs
        (veiculo_marca, veiculo_modelo, veiculo_motor, veiculo_ano_inicio, veiculo_ano_fim, viscosidade, capacidade_litros, certificacao, fonte)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'manual')
    `).run(marca, modelo || null, motor || null, ano_inicio || null, ano_fim || null, viscosidade || null, capacidade_litros || null, certificacao || null);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ erro: err.message });
  }
});

// Lista especificações de óleo
app.get('/oleo-specs', (req, res) => {
  const rows = dbV.prepare('SELECT * FROM oleo_specs ORDER BY veiculo_marca, veiculo_modelo LIMIT 200').all();
  res.json(rows);
});

// Lista filtros cadastrados
app.get('/filtros', (req, res) => {
  const rows = dbV.prepare('SELECT * FROM veiculos_filtros ORDER BY marca, modelo LIMIT 200').all();
  res.json(rows);
});

// Health check — em /health para NÃO conflitar com o único ponto de entrada
// HTML (public/index.html), servido em / pelo express.static.
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    cache: stmtCacheCount.get().c,
    filtros: stmtFiltroCount.get().c,
    catalogo: dbCat ? stmtProdCount.get().c : 0,
    ia_configurada: !!process.env.OPENROUTER_API_KEY,
    escrita_protegida: !!process.env.NOVOMEC_WRITE_TOKEN,
  });
});

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
console.log(`\n🔧 Novomec — AI Native`);
    console.log(`📋 Ex: http://localhost:${PORT}/consulta/ABC1234`);
    console.log(`🗂  Cache: ${stmtCacheCount.get().c} placas`);
    console.log(`📦 Catálogo: ${stmtProdCount.get().c} produtos`);
  console.log(`📌 Filtros: ${stmtFiltroCount.get().c} associações`);
  console.log(`⛽  Lubrificantes: ${process.env.X_RAPIDAPI_KEY ? 'ATIVADA (Rapidapid)' : 'NÃO CONFIGURADA'}\n`);
});
