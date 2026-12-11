import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { eq, inArray } from "drizzle-orm";
import { connect } from "../src/db/client";
import { sessions, users, webPushSubscriptions } from "../src/db/schema";
import { validatePushSubscription, WEB_PUSH_BODY, WEB_PUSH_PATH, WEB_PUSH_TITLE } from "../src/domain/web-push.ts";
import { encryptPushSubscription, hashPushEndpoint } from "../src/server/web-push-crypto.ts";

const origin = process.env.VERIFY_ORIGIN ?? "http://127.0.0.1:3000";
const parsedOrigin = new URL(origin);
assert.equal(parsedOrigin.protocol, "http:", "the HTTP check is limited to loopback");
assert.equal(parsedOrigin.hostname, "127.0.0.1", "the check never leaves loopback");
if (process.env.DATABASE_URL) throw new Error("Run without inherited DATABASE_URL; the verifier reads only .env.local.");
if (existsSync(".env.local")) loadEnvFile(".env.local");
const databaseUrl = new URL(process.env.DATABASE_URL ?? "");
if (databaseUrl.protocol !== "postgres:" || databaseUrl.hostname !== "127.0.0.1" || databaseUrl.pathname !== "/novomec_demo") {
  throw new Error("Web Push verification is restricted to the local fictional novomec_demo database.");
}
Reflect.set(process.env, "NODE_ENV", "development");

const originBase = parsedOrigin.origin;
const apiUrl = new URL("/api/push/subscriptions", originBase);
const suffix = randomUUID();
const userIds = [`verify-push-owner-${suffix}`, `verify-push-outsider-${suffix}`];
const tokens = userIds.map(() => randomBytes(32).toString("hex"));
const cookie = (index: number) => `authjs.session-token=${tokens[index]}`;
const fakeSubscription = {
  endpoint: `https://push.test.invalid/subscription/${suffix}`,
  expirationTime: null,
  keys: { p256dh: "B".repeat(87), auth: "A".repeat(22) },
};
const fakeHash = hashPushEndpoint(fakeSubscription.endpoint);
const fakeEncryptionKey = Buffer.alloc(32, 23);
const { db, sql } = connect(databaseUrl.href);

async function post(body: object, options: { user?: number; origin?: string } = {}) {
  const headers: Record<string, string> = { "Content-Type": "application/json", Origin: options.origin ?? originBase };
  if (options.user !== undefined) headers.cookie = cookie(options.user);
  return fetch(apiUrl, { method: "POST", headers, body: JSON.stringify(body), redirect: "manual" });
}

try {
  const wrongOrigin = await post({ action: "register", subscription: {} }, { origin: "https://external.invalid" });
  assert.equal(wrongOrigin.status, 403, "cross-origin preference changes are rejected");
  const anonymous = await post({ action: "register", subscription: {} });
  assert.equal(anonymous.status, 401, "registration requires a session");

  const now = new Date();
  await db.insert(users).values(userIds.map((id, index) => ({
    id,
    name: `Conta push fictícia ${index + 1}`,
    email: `push-${suffix}-${index}@example.invalid`,
    hirer: index === 0,
    demo: true,
  })));
  await db.insert(sessions).values(tokens.map((sessionToken, index) => ({
    sessionToken,
    userId: userIds[index]!,
    expires: new Date(now.getTime() + 60 * 60_000),
  })));
  await db.insert(webPushSubscriptions).values({
    userId: userIds[0]!,
    endpointHash: fakeHash,
    encryptedSubscription: encryptPushSubscription(fakeSubscription, fakeEncryptionKey),
  });

  const privatePage = await fetch(new URL("/avisos", originBase), { headers: { cookie: cookie(0) } });
  assert.equal(privatePage.status, 200);
  const privateHtml = await privatePage.text();
  assert.match(privateHtml, /Notificações neste dispositivo/);
  assert.match(privateHtml, /desligadas nesta prévia/);
  assert.match(privateHtml, /Caixa de avisos/);
  assert.doesNotMatch(privateHtml, /push\.test\.invalid|fake-token|privateKey|WEB_PUSH_PRIVATE_KEY/i);
  assert.equal((await fetch(new URL("/avisos", originBase), { redirect: "manual" })).status, 307, "private notices still require a session");

  const statusOwner = await post({ action: "status", endpointHash: fakeHash }, { user: 0 });
  assert.equal(statusOwner.status, 200);
  const ownerResult = await statusOwner.json() as { enabled: boolean; publicKey: string | null; active: boolean };
  assert.deepEqual(ownerResult, { ok: true, enabled: false, publicKey: null, active: true });

  const statusOutsider = await post({ action: "status", endpointHash: fakeHash }, { user: 1 });
  assert.equal(statusOutsider.status, 200);
  assert.deepEqual(await statusOutsider.json(), { ok: true, enabled: false, publicKey: null, active: false }, "device state is scoped to the session owner");
  const wrongOwnerRevoke = await post({ action: "revoke", endpointHash: fakeHash }, { user: 1 });
  assert.equal(wrongOwnerRevoke.status, 200);
  const beforeOwnerRevoke = await db.select({ revokedAt: webPushSubscriptions.revokedAt }).from(webPushSubscriptions)
    .where(eq(webPushSubscriptions.endpointHash, fakeHash)).limit(1);
  assert.equal(beforeOwnerRevoke[0]?.revokedAt, null, "another account cannot revoke a device subscription");

  const registerWhenDisabled = await post({ action: "register", subscription: fakeSubscription }, { user: 0 });
  assert.equal(registerWhenDisabled.status, 503, "development without approved configuration never registers a device");
  assert.doesNotMatch(await registerWhenDisabled.text(), /push\.test\.invalid|publicKey|privateKey|encryption/i);
  const oversized = await fetch(apiUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: originBase, cookie: cookie(0) },
    body: "x".repeat(8193),
  });
  assert.equal(oversized.status, 413, "subscription input has a strict body-size limit");

  const revokeOwner = await post({ action: "revoke", endpointHash: fakeHash }, { user: 0 });
  assert.equal(revokeOwner.status, 200);
  const afterOwnerRevoke = await post({ action: "status", endpointHash: fakeHash }, { user: 0 });
  assert.deepEqual(await afterOwnerRevoke.json(), { ok: true, enabled: false, publicKey: null, active: false });
  assert.deepEqual(validatePushSubscription(fakeSubscription, (host) => host === "push.test.invalid"), fakeSubscription);
  assert.equal(WEB_PUSH_TITLE, "Freela Limeira");
  assert.equal(WEB_PUSH_BODY, "Você tem um novo aviso. Abra o app para conferir.");
  assert.equal(WEB_PUSH_PATH, "/avisos");
  console.log("Web Push verificado por HTTP/PostgreSQL fictício: sessão, same-origin, escopo de titular, corpo limitado e configuração desligada; sem permissão de navegador, entrega ou chamada a provedor.");
} finally {
  await db.delete(users).where(inArray(users.id, userIds));
  await sql.end({ timeout: 2 });
}
