const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const GT_FILE = path.join(DATA_DIR, 'oleo_capacidade_gt.json');
const GT_FONTE = 'GT Oil tabela aplicacao mar/2024';
const MAXON_FILE = path.join(DATA_DIR, 'oleo_maxon.json');
const MAXON_FONTE = 'Maxon Oil tabela lubrificacao digital';

function norm(s) {
  return String(s || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Canoniza marca para casar variacoes (GT Oil "KIA MOTORS"/"MERCEDES" vs API "KIA"/"MERCEDES-BENZ")
function canonMarca(s) {
  const n = norm(s).replace(/\s+/g, '');
  if (n === 'KIAMOTORS') return 'KIA';
  if (n === 'MERCEDES' || n === 'MERCEDESBENZ') return 'MERCEDESBENZ';
  return n;
}

function initTable(dbV) {
  dbV.exec(`
    CREATE TABLE IF NOT EXISTS oleo_capacidade (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      marca TEXT NOT NULL,
      modelo TEXT NOT NULL,
      motor TEXT,
      ano_inicio INTEGER,
      ano_fim INTEGER,
      viscosidade TEXT,
      capacidade_litros REAL NOT NULL,
      certificacao TEXT,
      tipo_veiculo TEXT DEFAULT 'leve',
      fonte TEXT,
      verificado INTEGER DEFAULT 1,
      UNIQUE(marca, modelo, motor, ano_inicio)
    )
  `);
  try { dbV.exec('ALTER TABLE oleo_capacidade ADD COLUMN viscosidade TEXT'); } catch {}
  try { dbV.exec('ALTER TABLE oleo_capacidade ADD COLUMN certificacao TEXT'); } catch {}
  try { dbV.exec('ALTER TABLE oleo_capacidade ADD COLUMN tipo_veiculo TEXT DEFAULT \'leve\''); } catch {}
}

function carregarArquivo(dbV, file, fonte) {
  if (!fs.existsSync(file)) {
    console.warn('[oleocapacidade] dataset nao encontrado:', file);
    return 0;
  }
  const rows = JSON.parse(fs.readFileSync(file, 'utf8'));
  const ins = dbV.prepare(`
    INSERT OR IGNORE INTO oleo_capacidade
      (marca, modelo, motor, ano_inicio, ano_fim, viscosidade, capacidade_litros, certificacao, tipo_veiculo, fonte, verificado)
    VALUES (@marca, @modelo, @motor, @ano_inicio, @ano_fim, @viscosidade, @capacidade_litros, @certificacao, @tipo_veiculo, @fonte, 1)
  `);
  dbV.exec('BEGIN');
  try {
      for (const r of rows) {
        ins.run({
          marca: r.marca,
          modelo: r.modelo,
          motor: r.motor || null,
          ano_inicio: r.ano_inicio == null ? -1 : r.ano_inicio,
          ano_fim: r.ano_fim == null ? null : r.ano_fim,
          viscosidade: r.viscosidade ?? null,
          capacidade_litros: r.capacidade_litros,
          certificacao: r.certificacao ?? null,
          tipo_veiculo: r.tipo_veiculo ?? 'leve',
          fonte: r.fonte || fonte,
        });
      }
    dbV.exec('COMMIT');
  } catch (e) {
    dbV.exec('ROLLBACK');
    throw e;
  }
  return rows.length;
}

function carregarCapacidades(dbV) {
  initTable(dbV);
  const nGt = carregarArquivo(dbV, GT_FILE, GT_FONTE);
  const nMaxon = carregarArquivo(dbV, MAXON_FILE, MAXON_FONTE);
  return nGt + nMaxon;
}

// Score de uma linha candidata. soViscosidade => exige viscosidade preenchida.
function pontuar(c, mCanon, moNorm, motNorm, anoN, soViscosidade) {
  if (canonMarca(c.marca) !== mCanon) return -1;
  if (soViscosidade && !c.viscosidade) return -1;
  const cm = norm(c.modelo);
  if (!cm) return -1;
  let mScore = 0;
  if (cm === moNorm) mScore = 3;
  else if (moNorm && (cm.includes(moNorm) || moNorm.includes(cm))) mScore = 2;
  if (mScore === 0) return -1;
  let aScore = 1;
  if (anoN && c.ano_inicio > 0 && c.ano_fim > 0 && anoN >= c.ano_inicio && anoN <= c.ano_fim) aScore = 2;
  else if (anoN && c.ano_inicio > 0 && Math.abs(anoN - c.ano_inicio) <= 3) aScore = 1;
  let motScore = 0;
  const cc = norm(c.motor);
  if (motNorm && cc && (cc.includes(motNorm) || motNorm.includes(cc))) motScore = 2;
  return mScore + aScore + motScore;
}

function buscar(dbV, mCanon, moNorm, motNorm, anoN, soViscosidade) {
  const todos = dbV.prepare('SELECT * FROM oleo_capacidade').all();
  let best = null, bestScore = -1;
  for (const c of todos) {
    const s = pontuar(c, mCanon, moNorm, motNorm, anoN, soViscosidade);
    if (s > bestScore) { bestScore = s; best = c; }
  }
  return best;
}

// Retorna capacidade + viscosidade VERIFICADAS do fabricante para a combinacao.
// Merge: capacidade vem da melhor linha (ex.: GT Oil com ano exato); viscosidade
// vem de QUALQUER linha verificada casada (ex.: Maxon), mesmo que de outra fonte.
// Assim o carro nunca fica sem viscosidade verificada quando ela existe na base.
function consultarCapacidade(dbV, marca, modelo, ano, motor) {
  const mCanon = canonMarca(marca);
  if (!mCanon) return null;
  const moNorm = norm(modelo);
  const motNorm = norm(motor);
  const anoN = parseInt(ano, 10);

  const capBest = buscar(dbV, mCanon, moNorm, motNorm, anoN, false);
  const viscBest = buscar(dbV, mCanon, moNorm, motNorm, anoN, true);
  const best = capBest || viscBest;
  if (!best) return null;

  const fontes = [];
  if (capBest && capBest.fonte) fontes.push(capBest.fonte);
  if (viscBest && viscBest.fonte && viscBest.fonte !== (capBest && capBest.fonte)) fontes.push(viscBest.fonte);

  return {
    viscosidade: viscBest ? viscBest.viscosidade : null,
    capacidade_litros: best.capacidade_litros,
    certificacao: (viscBest && viscBest.certificacao) || (best.certificacao) || null,
    fonte: fontes.length ? fontes.join(' | ') : best.fonte,
    verificado: true,
    motor: best.motor,
  };
}

module.exports = { carregarCapacidades, consultarCapacidade, initTable };
