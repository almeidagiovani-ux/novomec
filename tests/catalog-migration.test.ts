import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { profileFunctions } from "../src/domain/profile-functions.ts";

test("catalog migration preserves the canonical codes, names and order without overwriting existing rows", () => {
  const sql = readFileSync(new URL("../drizzle/0016_function_catalog.sql", import.meta.url), "utf8");
  const values = [...sql.matchAll(/^\s*\('([^']+)', '([^']+)', (\d+)\)/gm)]
    .map(([, slug, name, order]) => ({ slug, name, sortOrder: Number(order) }));
  assert.deepEqual(values, profileFunctions.map(({ slug, name, sortOrder }) => ({ slug, name, sortOrder })));
  assert.equal(new Set(values.map((item) => item.slug)).size, values.length);
  assert.equal(new Set(values.map((item) => item.name)).size, values.length);
  assert.match(sql, /ON CONFLICT DO NOTHING/i);
});
