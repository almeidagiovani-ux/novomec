// @vitest-environment node

import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";

import { afterEach, describe, expect, it } from "vitest";

const createdFiles: string[] = [];

afterEach(() => {
  for (const file of createdFiles.splice(0)) rmSync(file, { force: true });
});

describe("isolated SQLite migration", () => {
  it("creates the schema from zero and keeps vehicle writes idempotent", () => {
    const tempDir = resolve(process.cwd(), ".tmp", "qa-db");
    mkdirSync(tempDir, { recursive: true });
    const dbPath = resolve(tempDir, `${randomUUID()}.db`);
    createdFiles.push(dbPath);

    const database = new DatabaseSync(dbPath);
    const migrationsRoot = resolve(process.cwd(), "prisma", "migrations");
    for (const directory of readdirSync(migrationsRoot).sort()) {
      const migrationPath = resolve(migrationsRoot, directory, "migration.sql");
      try {
        database.exec(readFileSync(migrationPath, "utf8"));
      } catch (error) {
        if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
          continue;
        }
        throw error;
      }
    }

    const upsert = database.prepare(`
      INSERT INTO veiculos_cache (placa, marca, modelo, ano_modelo)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(placa) DO UPDATE SET
        marca = excluded.marca,
        modelo = excluded.modelo,
        ano_modelo = excluded.ano_modelo
    `);
    upsert.run("NOV1A23", "MARCA QA", "MODELO QA", 2024);
    upsert.run("NOV1A23", "MARCA QA", "MODELO QA", 2024);

    const count = database
      .prepare("SELECT COUNT(*) AS total FROM veiculos_cache WHERE placa = ?")
      .get("NOV1A23") as { total: number };
    expect(count.total).toBe(1);
    expect(
      database
        .prepare("SELECT COUNT(*) AS total FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
        .get(),
    ).toMatchObject({ total: 26 });

    for (const table of [
      "fontes_lubrificacao",
      "recomendacoes_lubrificacao",
      "consultas_lubrificante_api",
      "fontes_catalogo_filtros",
      "paginas_catalogo_filtros",
      "aplicacoes_catalogo_filtros",
      "correspondencias_catalogo_filtros",
      "fontes_identidade_veicular",
      "frota_nacional_veiculos",
      "consultas_placa",
      "checklists",
      "checklist_itens",
      "clientes",
      "ordens_servico",
      "ordem_servico_itens",
    ]) {
      expect(
        database
          .prepare("SELECT COUNT(*) AS total FROM sqlite_master WHERE type = 'table' AND name = ?")
          .get(table),
      ).toMatchObject({ total: 1 });
    }

    database.prepare(`
      INSERT INTO fontes_tecnicas
        (id, fabricante, titulo, tipo, url, dominio, oficial, consultado_em)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      "manual-qa",
      "FABRICANTE QA",
      "Manual QA",
      "manual_oem",
      "https://example.test/manual.pdf",
      "example.test",
      1,
      "2026-07-14",
    );
    database.prepare(`
      INSERT INTO evidencias_tecnicas
        (id, fonte_id, categoria, marca, modelo, status)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run("evidencia-qa", "manual-qa", "oleo_motor", "MARCA QA", "MODELO QA", "revisada");
    expect(
      database.prepare("SELECT COUNT(*) AS total FROM evidencias_tecnicas").get(),
    ).toMatchObject({ total: 1 });

    database.prepare(`
      INSERT INTO cross_references (codigo_original, marca, codigo_marca)
      VALUES (?, ?, ?)
    `).run("QA100", "MARCA QA", "REF100");
    expect(
      database
        .prepare(`
          SELECT categoria, fonte, verificado, revisado_em
          FROM cross_references
          WHERE codigo_original = ?
        `)
        .get("QA100"),
    ).toMatchObject({ categoria: null, fonte: null, verificado: 0, revisado_em: null });
    database.close();
  });
});
