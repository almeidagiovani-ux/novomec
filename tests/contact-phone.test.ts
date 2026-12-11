import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { resolveComposerEffect } from "../src/domain/composer-focus.ts";
import {
  decryptPhone,
  encryptPhone,
  formatBrazilianPhone,
  maskBrazilianPhone,
  normalizeBrazilianPhone,
  PHONE_CONSENT_TEST_SENTINEL,
} from "../src/domain/phone-consent.ts";

test("após envio próprio, o compositor foca e limpa; em erro mantém texto; atualização externa não rouba foco", () => {
  assert.deepEqual(resolveComposerEffect({ status: "sent", messageId: "mensagem-ficticia" }, true), {
    handled: true,
    focus: true,
    clearDraft: true,
    messageId: "mensagem-ficticia",
  });
  assert.deepEqual(resolveComposerEffect({ status: "error", code: "rate" }, true), {
    handled: true,
    focus: true,
    clearDraft: false,
  });
  assert.deepEqual(resolveComposerEffect({ status: "sent", messageId: "externa" }, false), { handled: false });
});

test("rótulo de bloqueio inclui o checkbox e tem área tátil mínima", () => {
  const page = readFileSync(new URL("../src/app/conversas/[id]/page.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../src/app/conversas/conversation.module.css", import.meta.url), "utf8");
  assert.match(page, /<label>\s*<input type="checkbox" name="confirmBlock"[^>]*\/>\s*Confirmo que quero bloquear novas mensagens\s*<\/label>/);
  assert.match(css, /\.blockSection label\s*\{[^}]*min-height:\s*2\.75rem/);
  assert.match(css, /\.blockSection label\s*\{[^}]*cursor:\s*pointer/);
  assert.match(css, /\.blockSection label\s*\{[^}]*touch-action:\s*manipulation/);
});

test("número de teste inválido em produção só é aceito no modo demo local e sai cifrado", () => {
  const saved = {
    nodeEnv: process.env.NODE_ENV,
    demoMode: process.env.DEMO_MODE,
    phoneTestMode: process.env.PHONE_CONSENT_TEST_MODE,
    key: process.env.CONTACT_PHONE_ENCRYPTION_KEY,
  };
  try {
    Reflect.set(process.env, "NODE_ENV", "development");
    process.env.DEMO_MODE = "true";
    process.env.PHONE_CONSENT_TEST_MODE = "true";
    process.env.CONTACT_PHONE_ENCRYPTION_KEY = randomBytes(32).toString("base64");
    const normalized = normalizeBrazilianPhone(PHONE_CONSENT_TEST_SENTINEL);
    assert.equal(normalized, "+5500000000000");
    assert.equal(formatBrazilianPhone(normalized!), "+55 (00) 00000-0000");
    assert.equal(maskBrazilianPhone(normalized!), "+55 (00) •••••-••00");
    const encrypted = encryptPhone(normalized!);
    assert.notEqual(encrypted, normalized);
    assert.equal(encrypted.includes(PHONE_CONSENT_TEST_SENTINEL), false);
    assert.equal(decryptPhone(encrypted), normalized);
    assert.notEqual(encryptPhone(normalized!), encrypted, "cada gravação usa IV aleatório");

    process.env.PHONE_CONSENT_TEST_MODE = "false";
    assert.equal(normalizeBrazilianPhone(PHONE_CONSENT_TEST_SENTINEL), null);
  } finally {
    for (const [name, value] of Object.entries({
      NODE_ENV: saved.nodeEnv,
      DEMO_MODE: saved.demoMode,
      PHONE_CONSENT_TEST_MODE: saved.phoneTestMode,
      CONTACT_PHONE_ENCRYPTION_KEY: saved.key,
    })) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});

test("painel de telefone exige aceite explícito, nasce desligado e não cria links de chamada ou WhatsApp", () => {
  const panel = readFileSync(new URL("../src/app/contact-phone/phone-consent-panel.tsx", import.meta.url), "utf8");
  assert.match(panel, /type="checkbox" name="sharePhone" defaultChecked=\{view\.owner\.shared\}/);
  assert.match(panel, /Autorizo a outra parte a ver meu telefone neste/);
  assert.match(panel, /type="tel"[\s\S]*?autoComplete="tel"/);
  assert.doesNotMatch(panel, /href=\{`?(?:tel:|https:\/\/wa\.me)/);
});
