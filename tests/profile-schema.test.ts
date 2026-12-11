import assert from "node:assert/strict";
import { test } from "node:test";
import { getTableConfig } from "drizzle-orm/pg-core";
import * as schema from "../src/db/schema.ts";

const expectedTables = [
  "profiles",
  "establishments",
  "functionCatalog",
  "workerFunctions",
  "availabilityWindows",
  "availabilityExceptions",
] as const;

test("o esquema da Fase 2 exporta cada tabela do perfil", () => {
  for (const tableName of expectedTables) {
    assert.equal(typeof schema[tableName], "object", `${tableName} deve existir`);
  }
});

test("competências têm chave composta e referência ao catálogo", () => {
  assert.ok(schema.workerFunctions, "workerFunctions deve existir");
  if (!schema.workerFunctions) return;
  const config = getTableConfig(schema.workerFunctions);
  assert.deepEqual(config.primaryKeys[0]?.columns.map((column) => column.name).sort(), ["function_slug", "user_id"]);
  assert.equal(config.foreignKeys.length, 2);
});

test("exceções de disponibilidade são únicas por pessoa e data", () => {
  assert.ok(schema.availabilityExceptions, "availabilityExceptions deve existir");
  if (!schema.availabilityExceptions) return;
  const config = getTableConfig(schema.availabilityExceptions);
  assert.ok(config.uniqueConstraints.some((constraint) => constraint.columns.map((column) => column.name).sort().join(",") === "date,user_id"));
});

test("timestamp de criação do perfil é anulável para não classificar registros legados como novos", () => {
  const config = getTableConfig(schema.profiles);
  const createdAt = config.columns.find((column) => column.name === "created_at");
  assert.ok(createdAt);
  assert.equal(createdAt?.notNull, false);
});
