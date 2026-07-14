/**
 * Importa os dados legados (veiculos.db + catalogo.db) para o SQLite unificado
 * gerenciado pelo Prisma (prisma/dev.db).
 *
 * Fontes lidas em modo somente-leitura (preservadas intactas — D-003).
 * Idempotente: limpa as tabelas de destino antes de reimportar.
 *
 * Uso: npm run migrate:legacy   (ou via prisma/seed.ts em `prisma migrate`)
 */
import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";

const ROOT = process.cwd();
const VEICULOS_DB = path.join(ROOT, "veiculos.db");
const CATALOGO_DB = path.join(ROOT, "catalogo.db");

type Delegate = {
  deleteMany: (args?: unknown) => Promise<unknown>;
  createMany: (args: { data: Record<string, unknown>[] }) => Promise<{ count: number }>;
};

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

function readTable(dbPath: string, table: string): Record<string, unknown>[] {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    return db.prepare(`SELECT * FROM "${table}"`).all() as Record<string, unknown>[];
  } finally {
    db.close();
  }
}

// Colunas cujo tipo lógico (Prisma) é numérico, mas que o SQLite de origem pode
// ter armazenado como TEXT (tipagem dinâmica). Coeridas na importação.
const INT_COLS: Record<string, string[]> = {
  aplicacoes: ["CodigoAplicacao"],
  oleo_capacidade: ["id", "ano_inicio", "ano_fim", "verificado"],
  oleo_specs: ["id", "veiculo_ano_inicio", "veiculo_ano_fim", "verificado"],
  veiculos_cache: ["ano_modelo", "ano_fabricacao", "filtro_encontrado"],
  veiculos_filtros: ["id", "ano_inicio", "ano_fim"],
  produtos: ["id"],
};
const FLOAT_COLS: Record<string, string[]> = {
  oleo_capacidade: ["capacidade_litros"],
  oleo_specs: ["capacidade_litros"],
};

function coerceRow(row: Record<string, unknown>, label: string): Record<string, unknown> {
  const ints = INT_COLS[label] ?? [];
  const floats = FLOAT_COLS[label] ?? [];
  for (const c of ints) {
    const v = row[c];
    if (v === null || v === undefined || v === "") row[c] = null;
    else if (typeof v === "string") {
      const n = parseInt(v, 10);
      row[c] = Number.isNaN(n) ? null : n;
    }
  }
  for (const c of floats) {
    const v = row[c];
    if (v === null || v === undefined || v === "") row[c] = null;
    else if (typeof v === "string") {
      const n = parseFloat(v.replace(",", "."));
      row[c] = Number.isNaN(n) ? null : n;
    }
  }
  return row;
}

async function importTable(
  delegate: Delegate,
  dbPath: string,
  sourceTable: string,
  label: string,
): Promise<number> {
  const rows = readTable(dbPath, sourceTable).map((r) => coerceRow(r, label));
  await delegate.deleteMany();
  if (rows.length === 0) {
    console.log(`  ${label.padEnd(18)} 0 (fonte vazia)`);
    return 0;
  }
  const numCols = Object.keys(rows[0] as Record<string, unknown>).length;
  const batchSize = Math.max(1, Math.floor(800 / numCols));
  let inserted = 0;
  for (const batch of chunk(rows, batchSize)) {
    const res = await delegate.createMany({ data: batch });
    inserted += res.count;
  }
  const ok = inserted === rows.length ? "OK" : `!! fonte=${rows.length}`;
  console.log(`  ${label.padEnd(18)} ${inserted} ${ok === "OK" ? "" : ok}`.trimEnd());
  return inserted;
}

async function main() {
  for (const f of [VEICULOS_DB, CATALOGO_DB]) {
    if (!fs.existsSync(f)) {
      throw new Error(`Banco de origem não encontrado: ${f}`);
    }
  }

  const prisma = new PrismaClient();
  console.log("Importando dados legados -> prisma/dev.db\n");
  try {
    const counts: Record<string, number> = {};
    counts.aplicacoes = await importTable(prisma.aplicacoes as unknown as Delegate, VEICULOS_DB, "aplicacoes", "aplicacoes");
    counts.brand_aliases = await importTable(prisma.brand_aliases as unknown as Delegate, VEICULOS_DB, "brand_aliases", "brand_aliases");
    counts.cross_references = await importTable(prisma.cross_references as unknown as Delegate, VEICULOS_DB, "cross_references", "cross_references");
    counts.oleo_capacidade = await importTable(prisma.oleo_capacidade as unknown as Delegate, VEICULOS_DB, "oleo_capacidade", "oleo_capacidade");
    counts.oleo_specs = await importTable(prisma.oleo_specs as unknown as Delegate, VEICULOS_DB, "oleo_specs", "oleo_specs");
    counts.veiculos_cache = await importTable(prisma.veiculos_cache as unknown as Delegate, VEICULOS_DB, "veiculos_cache", "veiculos_cache");
    counts.veiculos_filtros = await importTable(prisma.veiculos_filtros as unknown as Delegate, VEICULOS_DB, "veiculos_filtros", "veiculos_filtros");
    counts.produtos = await importTable(prisma.produtos as unknown as Delegate, CATALOGO_DB, "produtos", "produtos");

    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    console.log(`\nTotal de registros importados: ${total}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
