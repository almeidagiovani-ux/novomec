import { asc, and, eq, gt, inArray, isNull, lte, or } from "drizzle-orm";
import { sendNotification } from "web-push";
import { database } from "../src/db/client";
import { internalNotifications, webPushOutbox, webPushSubscriptions } from "../src/db/schema";
import { WEB_PUSH_MAX_ATTEMPTS, nextPushAttempt } from "../src/domain/web-push";
import { decryptPushSubscription } from "../src/server/web-push-crypto";
import { getWebPushServerConfig } from "../src/server/web-push-config";
import { sendGenericPush } from "../src/server/web-push-send";

const config = getWebPushServerConfig();
if (!config || process.env.NODE_ENV !== "production") {
  throw new Error("Web Push dispatcher requires an explicitly configured production environment.");
}

const db = database();
const now = new Date();
await db.update(webPushOutbox).set({ status: "expired", lockedUntil: null })
  .where(and(eq(webPushOutbox.status, "pending"), lte(webPushOutbox.expiresAt, now)));

const batch = await db.transaction(async (tx) => {
  const pending = await tx.select({
    id: webPushOutbox.id,
    attempts: webPushOutbox.attempts,
    expiresAt: webPushOutbox.expiresAt,
    lockedUntil: webPushOutbox.lockedUntil,
    subscriptionId: webPushSubscriptions.id,
    encryptedSubscription: webPushSubscriptions.encryptedSubscription,
    subscriptionExpiresAt: webPushSubscriptions.expiresAt,
  }).from(webPushOutbox)
    .innerJoin(webPushSubscriptions, eq(webPushSubscriptions.id, webPushOutbox.subscriptionId))
    .innerJoin(internalNotifications, eq(internalNotifications.id, webPushOutbox.notificationId))
    .where(and(
      eq(webPushOutbox.status, "pending"),
      lte(webPushOutbox.availableAt, now),
      gt(webPushOutbox.expiresAt, now),
      isNull(webPushSubscriptions.revokedAt),
      isNull(internalNotifications.readAt),
      or(isNull(webPushOutbox.lockedUntil), lte(webPushOutbox.lockedUntil, now)),
    )).orderBy(asc(webPushOutbox.availableAt), asc(webPushOutbox.createdAt))
    .limit(25)
    .for("update", { skipLocked: true });
  if (pending.length) {
    await tx.update(webPushOutbox).set({ lockedUntil: new Date(now.getTime() + 2 * 60_000) })
      .where(inArray(webPushOutbox.id, pending.map((item) => item.id)));
  }
  return pending;
});

const totals = { claimed: batch.length, delivered: 0, retrying: 0, invalid: 0, expired: 0, exhausted: 0 };
for (const item of batch) {
  const [stillEligible] = await db.select({ id: webPushOutbox.id }).from(webPushOutbox)
    .innerJoin(webPushSubscriptions, eq(webPushSubscriptions.id, webPushOutbox.subscriptionId))
    .innerJoin(internalNotifications, eq(internalNotifications.id, webPushOutbox.notificationId))
    .where(and(
      eq(webPushOutbox.id, item.id),
      eq(webPushOutbox.status, "pending"),
      isNull(webPushSubscriptions.revokedAt),
      isNull(internalNotifications.readAt),
      gt(webPushOutbox.expiresAt, new Date()),
    )).limit(1);
  if (!stillEligible) {
    totals.expired += 1;
    continue;
  }
  const remainingSeconds = Math.floor((item.expiresAt.getTime() - Date.now()) / 1000);
  if (remainingSeconds <= 0 || (item.subscriptionExpiresAt && item.subscriptionExpiresAt.getTime() <= Date.now())) {
    await db.update(webPushOutbox).set({ status: "expired", lockedUntil: null })
      .where(eq(webPushOutbox.id, item.id));
    totals.expired += 1;
    continue;
  }

  let subscription;
  try {
    subscription = decryptPushSubscription(item.encryptedSubscription, config.encryptionKey);
  } catch {
    await db.transaction(async (tx) => {
      await tx.update(webPushOutbox).set({ status: "invalid_subscription", failureCode: "invalid_encrypted_subscription", lockedUntil: null })
        .where(eq(webPushOutbox.id, item.id));
      await tx.update(webPushSubscriptions).set({ revokedAt: new Date(), updatedAt: new Date() })
        .where(eq(webPushSubscriptions.id, item.subscriptionId));
      await tx.update(webPushOutbox).set({ status: "invalid_subscription", failureCode: "invalid_encrypted_subscription", lockedUntil: null })
        .where(and(eq(webPushOutbox.subscriptionId, item.subscriptionId), eq(webPushOutbox.status, "pending")));
    });
    totals.invalid += 1;
    continue;
  }

  try {
    await sendGenericPush((currentSubscription, payload, options) => sendNotification(currentSubscription, payload, {
      ...options,
      vapidDetails: { subject: config.subject, publicKey: config.publicKey, privateKey: config.privateKey },
      timeout: 10_000,
    }), subscription, remainingSeconds);
    await db.update(webPushOutbox).set({ status: "delivered", deliveredAt: new Date(), attempts: item.attempts + 1, failureCode: null, lockedUntil: null })
      .where(eq(webPushOutbox.id, item.id));
    totals.delivered += 1;
  } catch (error) {
    const statusCode = typeof error === "object" && error !== null && "statusCode" in error &&
      typeof error.statusCode === "number" ? error.statusCode : null;
    if (statusCode === 404 || statusCode === 410) {
      await db.transaction(async (tx) => {
        await tx.update(webPushSubscriptions).set({ revokedAt: new Date(), updatedAt: new Date() })
          .where(eq(webPushSubscriptions.id, item.subscriptionId));
        await tx.update(webPushOutbox).set({ status: "invalid_subscription", failureCode: "invalid_subscription", lockedUntil: null })
          .where(and(eq(webPushOutbox.subscriptionId, item.subscriptionId), eq(webPushOutbox.status, "pending")));
      });
      totals.invalid += 1;
      continue;
    }
    const retry = nextPushAttempt(item.attempts, new Date());
    await db.update(webPushOutbox).set({
      status: retry.exhausted ? "exhausted" : "pending",
      attempts: Math.min(WEB_PUSH_MAX_ATTEMPTS, retry.attempts),
      availableAt: retry.availableAt ?? now,
      failureCode: "temporary_failure",
      lockedUntil: null,
    }).where(eq(webPushOutbox.id, item.id));
    totals[retry.exhausted ? "exhausted" : "retrying"] += 1;
  }
}

console.info("Web Push batch finished", totals);
