import assert from "node:assert/strict";
import { test } from "node:test";
import { demoAccountAllowed, demoAllowed } from "../src/server/demo-policy.ts";

const allowed = {
  development: true,
  enabled: true,
  origin: "http://localhost:3000",
  host: "localhost:3000",
  database: "postgres://role:secret@127.0.0.1:55432/novomec_demo",
};

test("a demonstração exige desenvolvimento, origem local e banco dedicado", () => {
  assert.equal(demoAllowed(allowed), true);
  assert.equal(demoAllowed({ ...allowed, development: false }), false);
  assert.equal(demoAllowed({ ...allowed, enabled: false }), false);
  assert.equal(demoAllowed({ ...allowed, origin: "https://example.org" }), false);
  assert.equal(demoAllowed({ ...allowed, host: "example.org" }), false);
  assert.equal(demoAllowed({ ...allowed, database: allowed.database.replace("_demo", "_dev") }), false);
});

test("sessão fictícia permanece bloqueada fora da configuração local permitida", () => {
  const context = {
    development: true,
    enabled: true,
    appUrl: "http://localhost:3000",
    database: allowed.database,
  };
  assert.equal(demoAccountAllowed(true, context), true);
  assert.equal(demoAccountAllowed(false, { ...context, development: false, enabled: false }), true);
  assert.equal(demoAccountAllowed(true, { ...context, development: false }), false);
  assert.equal(demoAccountAllowed(true, { ...context, enabled: false }), false);
  assert.equal(demoAccountAllowed(true, { ...context, database: allowed.database.replace("_demo", "_dev") }), false);
  assert.equal(demoAccountAllowed(true, { ...context, appUrl: "https://example.org" }), false);
});
