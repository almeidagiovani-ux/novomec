const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');

const DB_DIR = path.join(__dirname, '..');

function openOrCreate(name) {
  const fp = path.join(DB_DIR, name);
  const exists = fs.existsSync(fp);
  const db = new DatabaseSync(fp);
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA foreign_keys = ON');
  return { db, exists };
}

function initCache(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS veiculos_cache (
      placa          TEXT PRIMARY KEY,
      marca          TEXT,
      modelo         TEXT,
      ano_modelo     INTEGER,
      ano_fabricacao INTEGER,
      cor            TEXT,
      chassi         TEXT,
      codigo_fipe    TEXT,
      valor_fipe     TEXT,
      mes_referencia TEXT,
      filtro_encontrado INTEGER DEFAULT 0,
      codigo_filtro_oleo        TEXT,
      codigo_filtro_ar          TEXT,
      codigo_filtro_combustivel TEXT,
      codigo_filtro_cabine      TEXT,
      dados_brutos   TEXT,
      dados_ia       TEXT,
      consultado_em  TEXT DEFAULT (datetime('now','localtime')),
      atualizado_em  TEXT DEFAULT (datetime('now','localtime'))
    )
  `);
  // Migrações para colunas que podem faltar (versões anteriores)
  try { db.exec("ALTER TABLE veiculos_cache ADD COLUMN dados_ia TEXT"); } catch {}
  try { db.exec("ALTER TABLE veiculos_cache ADD COLUMN motor TEXT"); } catch {}
}

function initOleoSpecs(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS oleo_specs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      veiculo_marca  TEXT NOT NULL,
      veiculo_modelo TEXT,
      veiculo_motor  TEXT,
      veiculo_ano_inicio INTEGER,
      veiculo_ano_fim    INTEGER,
      viscosidade    TEXT,
      capacidade_litros REAL,
      certificacao   TEXT,
      fonte          TEXT DEFAULT 'manual',
      verificado     INTEGER DEFAULT 0,
      UNIQUE(veiculo_marca, veiculo_modelo, veiculo_motor, veiculo_ano_inicio)
    )
  `);
  // Migração: adiciona a coluna verificado se o banco for antigo
  try { db.exec("ALTER TABLE oleo_specs ADD COLUMN verificado INTEGER DEFAULT 0"); } catch {}
  // Linhas manuais/curadas (fonte='manual') passam a ser verificado=1
  try { db.exec("UPDATE oleo_specs SET verificado = 1 WHERE verificado IS NULL OR verificado = 0"); } catch {}
}

function initFiltros(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS veiculos_filtros (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      marca        TEXT NOT NULL,
      modelo       TEXT NOT NULL,
      ano_inicio   INTEGER,
      ano_fim      INTEGER,
      motor        TEXT,
      codigo_filtro_oleo        TEXT,
      codigo_filtro_ar          TEXT,
      codigo_filtro_combustivel TEXT,
      codigo_filtro_cabine      TEXT,
      codigo_filtro_oleo_cambio TEXT,
      observacao   TEXT,
      fonte        TEXT DEFAULT 'manual',
      atualizado_em TEXT DEFAULT (datetime('now','localtime')),
      UNIQUE(marca, modelo, ano_inicio, ano_fim, motor)
    )
  `);
}

function openCatalogo() {
  const fp = path.join(DB_DIR, 'catalogo.db');
  if (!fs.existsSync(fp)) return null;
  const db = new DatabaseSync(fp, { readOnly: true });
  return db;
}

module.exports = { openOrCreate, initCache, initOleoSpecs, initFiltros, openCatalogo, initOleoCapacidade };

function initOleoCapacidade(db) {
  db.exec(`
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
  try { db.exec("ALTER TABLE oleo_capacidade ADD COLUMN viscosidade TEXT"); } catch {}
  try { db.exec("ALTER TABLE oleo_capacidade ADD COLUMN certificacao TEXT"); } catch {}
  try { db.exec("ALTER TABLE oleo_capacidade ADD COLUMN tipo_veiculo TEXT DEFAULT 'leve'"); } catch {}
}
