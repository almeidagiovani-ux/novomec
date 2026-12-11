import { and, eq, isNull } from "drizzle-orm";
import { auth } from "@/auth";
import { database } from "@/db/client";
import { webPushOutbox, webPushSubscriptions } from "@/db/schema";
import { validatePushSubscription } from "@/domain/web-push";
import { encryptPushSubscription, hashPushEndpoint } from "@/server/web-push-crypto";
import { getWebPushServerConfig, getWebPushPublicSettings } from "@/server/web-push-config";

const MAX_BODY_BYTES = 8192;
const HASH = /^[a-f0-9]{64}$/;

function json(data: object, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store, max-age=0" } });
}

async function readLimitedBody(request: Request) {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_BODY_BYTES) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(body);
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const requestUrl = new URL(request.url);
  const requestHost = request.headers.get("host");
  const forwardedProtocol = request.headers.get("x-forwarded-proto")?.split(",", 1)[0]?.trim();
  const expectedOrigin = requestHost && (forwardedProtocol === "https" || forwardedProtocol === "http")
    ? `${forwardedProtocol}://${requestHost}`
    : requestUrl.origin;
  if (!origin || (origin !== requestUrl.origin && origin !== expectedOrigin)) return json({ ok: false, message: "Origem inválida." }, 403);
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return json({ ok: false, message: "Entre para alterar as notificações deste dispositivo." }, 401);

  const raw = await readLimitedBody(request);
  if (raw === null) return json({ ok: false, message: "Solicitação inválida." }, 413);
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return json({ ok: false, message: "Solicitação inválida." }, 400); }
  if (!body || typeof body !== "object") return json({ ok: false, message: "Solicitação inválida." }, 400);
  const record = body as Record<string, unknown>;

  if (record.action === "status" || record.action === "revoke") {
    if (typeof record.endpointHash !== "string" || !HASH.test(record.endpointHash)) return json({ ok: false, message: "Dispositivo inválido." }, 400);
    if (record.action === "status") {
      const [subscription] = await database().select({ id: webPushSubscriptions.id }).from(webPushSubscriptions)
        .where(and(
          eq(webPushSubscriptions.userId, userId),
          eq(webPushSubscriptions.endpointHash, record.endpointHash),
          isNull(webPushSubscriptions.revokedAt),
        )).limit(1);
      return json({ ok: true, ...getWebPushPublicSettings(), active: Boolean(subscription) });
    }
    await database().transaction(async (tx) => {
      const [subscription] = await tx.update(webPushSubscriptions).set({ revokedAt: new Date(), updatedAt: new Date() })
        .where(and(
          eq(webPushSubscriptions.userId, userId),
          eq(webPushSubscriptions.endpointHash, record.endpointHash as string),
          isNull(webPushSubscriptions.revokedAt),
        )).returning({ id: webPushSubscriptions.id });
      if (!subscription) return;
      await tx.update(webPushOutbox).set({ status: "expired", lockedUntil: null })
        .where(and(eq(webPushOutbox.subscriptionId, subscription.id), eq(webPushOutbox.status, "pending")));
    });
    return json({ ok: true });
  }

  if (record.action !== "register") return json({ ok: false, message: "Ação inválida." }, 400);
  const config = getWebPushServerConfig();
  if (!config) return json({ ok: false, message: "Notificações neste dispositivo não estão configuradas neste ambiente." }, 503);
  const subscription = validatePushSubscription(record.subscription);
  if (!subscription) return json({ ok: false, message: "A inscrição deste dispositivo não pôde ser validada." }, 400);
  const expiresAt = subscription.expirationTime === null ? null : new Date(subscription.expirationTime);
  if (expiresAt && expiresAt.getTime() <= Date.now()) return json({ ok: false, message: "A inscrição deste dispositivo expirou." }, 400);

  const endpointHash = hashPushEndpoint(subscription.endpoint);
  const encryptedSubscription = encryptPushSubscription(subscription, config.encryptionKey);
  try {
    const result = await database().transaction(async (tx) => {
      const [existing] = await tx.select({ id: webPushSubscriptions.id, userId: webPushSubscriptions.userId, revokedAt: webPushSubscriptions.revokedAt })
        .from(webPushSubscriptions).where(eq(webPushSubscriptions.endpointHash, endpointHash)).for("update").limit(1);
      if (existing && existing.userId !== userId && existing.revokedAt === null) return "owned-by-another-account" as const;
      if (existing) {
        await tx.update(webPushSubscriptions).set({
          userId,
          encryptedSubscription,
          expiresAt,
          revokedAt: null,
          updatedAt: new Date(),
        }).where(eq(webPushSubscriptions.id, existing.id));
        await tx.update(webPushOutbox).set({ status: "expired", lockedUntil: null })
          .where(and(eq(webPushOutbox.subscriptionId, existing.id), eq(webPushOutbox.status, "pending")));
        return "registered" as const;
      }
      await tx.insert(webPushSubscriptions).values({ userId, endpointHash, encryptedSubscription, expiresAt });
      return "registered" as const;
    });
    if (result === "owned-by-another-account") return json({ ok: false, message: "Este dispositivo está vinculado a outra conta. Revogue a inscrição nessa conta antes de continuar." }, 409);
  } catch {
    return json({ ok: false, message: "Não foi possível salvar a preferência deste dispositivo. Tente novamente." }, 409);
  }
  return json({ ok: true, active: true });
}
