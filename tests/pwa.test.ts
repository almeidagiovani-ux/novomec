import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("PWA mantém cache offline mínimo e push genérico com destino protegido", () => {
  const manifest = readFileSync(new URL("../src/app/manifest.ts", import.meta.url), "utf8");
  const worker = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
  const registration = readFileSync(new URL("../src/app/_components/pwa-registration.tsx", import.meta.url), "utf8");
  const offline = readFileSync(new URL("../public/offline.html", import.meta.url), "utf8");
  assert.match(manifest, /display: "standalone"/);
  assert.match(manifest, /sizes: "192x192"/);
  assert.match(manifest, /sizes: "512x512"/);
  assert.match(registration, /register\("\/sw\.js"/);
  assert.match(registration, /updateViaCache: "none"/);
  assert.match(worker, /request\.mode === "navigate"/);
  assert.match(worker, /request\.method !== "GET"/);
  assert.match(worker, /url\.search \|\| !PUBLIC_ASSETS\.has\(url\.pathname\)/);
  assert.match(worker, /name\.startsWith\(APP_CACHE_PREFIX\)/);
  assert.match(worker, /addEventListener\(["']push["']/);
  assert.match(worker, /showNotification\("Freela Limeira"/);
  assert.match(worker, /Você tem um novo aviso\. Abra o app para conferir\./);
  assert.doesNotMatch(worker, /event\.data\.(json|text|arrayBuffer)/);
  assert.match(worker, /new URL\("\/avisos", self\.location\.origin\)/);
  assert.doesNotMatch(worker, /\bWEB_PUSH_(PUBLIC|PRIVATE)_KEY\b/);
  assert.doesNotMatch(offline, /demo-trabalhador|demo-contratante|@example|token|R\$|wa\.me/i);
  assert.match(offline, /dados pessoais não são guardados/);
});
