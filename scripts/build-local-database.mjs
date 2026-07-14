import { copyFileSync, mkdirSync, statSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import path from "node:path";

const root = process.cwd();
const source = path.resolve(root, "prisma", "dev.db");
const target = path.resolve(root, "prisma", "novomec.seed.db");

const sourceDb = new DatabaseSync(source);
sourceDb.exec("PRAGMA wal_checkpoint(TRUNCATE)");
const sourceIntegrity = sourceDb.prepare("PRAGMA integrity_check").get();
sourceDb.close();
if (sourceIntegrity.integrity_check !== "ok") {
  throw new Error(`Banco local corrompido: ${sourceIntegrity.integrity_check}`);
}

mkdirSync(path.dirname(target), { recursive: true });
copyFileSync(source, target);

const targetDb = new DatabaseSync(target);
targetDb.exec(`
  PRAGMA journal_mode = DELETE;
  PRAGMA temp_store = MEMORY;
  DELETE FROM veiculos_cache;
  DELETE FROM consultas_lubrificante_api;
  DELETE FROM pesquisas_tecnicas;
  VACUUM;
`);
const integrity = targetDb.prepare("PRAGMA integrity_check").get();
const counts = {
  oil: Number(targetDb.prepare("SELECT COUNT(1) AS value FROM recomendacoes_lubrificacao").get().value),
  filters: Number(targetDb.prepare("SELECT COUNT(1) AS value FROM aplicacoes_catalogo_filtros").get().value),
  crossReferences: Number(
    targetDb.prepare("SELECT COUNT(1) AS value FROM correspondencias_catalogo_filtros").get().value,
  ),
  fleet: Number(targetDb.prepare("SELECT COUNT(1) AS value FROM frota_nacional_veiculos").get().value),
  technicalEvidence: Number(targetDb.prepare("SELECT COUNT(1) AS value FROM evidencias_tecnicas").get().value),
  pendingOilReview: Number(
    targetDb
      .prepare("SELECT COUNT(1) AS value FROM recomendacoes_lubrificacao WHERE status LIKE '%pendente%'")
      .get().value,
  ),
  pendingOilSources: Number(
    targetDb
      .prepare("SELECT COUNT(1) AS value FROM fontes_lubrificacao WHERE status_extracao LIKE '%pendente%'")
      .get().value,
  ),
};
targetDb.close();

if (integrity.integrity_check !== "ok") {
  throw new Error(`Snapshot corrompido: ${integrity.integrity_check}`);
}
if (
  counts.oil < 5_000 ||
  counts.filters === 0 ||
  counts.fleet === 0 ||
  counts.pendingOilReview !== 0 ||
  counts.pendingOilSources !== 0
) {
  throw new Error(`Snapshot incompleto: ${JSON.stringify(counts)}`);
}

process.stdout.write(
  `${JSON.stringify({ file: path.relative(root, target), bytes: statSync(target).size, counts })}\n`,
);
