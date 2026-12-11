import assert from "node:assert/strict";
import test from "node:test";
import {
  makeGenericPushPayload,
  nextPushAttempt,
  validatePushSubscription,
} from "../src/domain/web-push.ts";
import { decryptPushSubscription, encryptPushSubscription, hashPushEndpoint } from "../src/server/web-push-crypto.ts";
import { sendGenericPush } from "../src/server/web-push-send.ts";
import { getWebPushServerConfig } from "../src/server/web-push-config.ts";

const testHost = (host: string) => host === "push.test.invalid";
const fakeSubscription = {
  endpoint: "https://push.test.invalid/subscription/fake-token",
  expirationTime: null,
  keys: { p256dh: "B".repeat(87), auth: "A".repeat(22) },
};

test("subscription validation permits only approved push endpoints and bounded public keys", () => {
  assert.equal(validatePushSubscription(fakeSubscription), null, "the test endpoint is not a real provider allowlist entry");
  assert.deepEqual(validatePushSubscription(fakeSubscription, testHost), fakeSubscription);
  assert.equal(validatePushSubscription({ ...fakeSubscription, endpoint: "http://push.test.invalid/x" }, testHost), null);
  assert.equal(validatePushSubscription({ ...fakeSubscription, endpoint: "https://user@push.test.invalid/x" }, testHost), null);
  assert.equal(validatePushSubscription({ ...fakeSubscription, endpoint: "https://localhost/x" }, testHost), null);
  assert.equal(validatePushSubscription({ ...fakeSubscription, keys: { p256dh: "short", auth: "short" } }, testHost), null);
});

test("subscription storage uses authenticated encryption and hashes endpoint lookup", () => {
  const key = Buffer.alloc(32, 7);
  const encrypted = encryptPushSubscription(fakeSubscription, key);
  assert.match(encrypted, /^v1\./);
  assert.doesNotMatch(encrypted, /push\.test\.invalid|fake-token|p256dh/);
  assert.deepEqual(decryptPushSubscription(encrypted, key, testHost), fakeSubscription);
  assert.equal(hashPushEndpoint(fakeSubscription.endpoint).length, 64);
  assert.throws(() => decryptPushSubscription(`${encrypted.slice(0, -2)}AA`, key, testHost));
  assert.throws(() => decryptPushSubscription(encrypted, Buffer.alloc(32, 8), testHost));
});

test("push transport receives a fixed generic payload and bounded TTL", async () => {
  const calls: unknown[] = [];
  const transport = async (...args: unknown[]) => { calls.push(args); return { statusCode: 201 }; };
  await sendGenericPush(transport, fakeSubscription, 100_000);
  assert.equal(calls.length, 1);
  const [subscription, rawPayload, options] = calls[0] as [unknown, string, Record<string, unknown>];
  assert.deepEqual(subscription, fakeSubscription);
  assert.deepEqual(JSON.parse(rawPayload), { title: "Freela Limeira", body: "Você tem um novo aviso. Abra o app para conferir.", url: "/avisos" });
  assert.deepEqual(makeGenericPushPayload(), JSON.parse(rawPayload));
  assert.deepEqual(options, { TTL: 86_400, urgency: "normal", topic: "freelimeira-aviso" }, "provider retention is capped at the outbox safety window");
  assert.doesNotMatch(rawPayload, /private|telefone|e-mail|endereço|@|R\$/i);
  assert.throws(() => sendGenericPush(transport, fakeSubscription, 0));
  assert.equal(calls.length, 1, "expired delivery windows never call the transport");
});

test("retry schedule is finite and exhausts after three attempts", () => {
  const now = new Date("2026-12-11T12:00:00.000Z");
  assert.deepEqual(nextPushAttempt(0, now), { attempts: 1, exhausted: false, availableAt: new Date(now.getTime() + 60_000) });
  assert.deepEqual(nextPushAttempt(1, now), { attempts: 2, exhausted: false, availableAt: new Date(now.getTime() + 5 * 60_000) });
  assert.deepEqual(nextPushAttempt(2, now), { attempts: 3, exhausted: true, availableAt: null });
});

test("push stays disabled outside production even if local values are present", () => {
  const original = Object.fromEntries(["NODE_ENV", "WEB_PUSH_ENABLED", "WEB_PUSH_PUBLIC_KEY", "WEB_PUSH_PRIVATE_KEY", "WEB_PUSH_SUBJECT", "WEB_PUSH_SUBSCRIPTION_ENCRYPTION_KEY"].map((key) => [key, process.env[key]]));
  try {
    Object.assign(process.env, {
      NODE_ENV: "development",
      WEB_PUSH_ENABLED: "true",
      WEB_PUSH_PUBLIC_KEY: "fake-public-key",
      WEB_PUSH_PRIVATE_KEY: "fake-private-key",
      WEB_PUSH_SUBJECT: "mailto:test@example.invalid",
      WEB_PUSH_SUBSCRIPTION_ENCRYPTION_KEY: "fake-encryption-key",
    });
    assert.equal(getWebPushServerConfig(), null);
  } finally {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});
