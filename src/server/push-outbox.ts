import { and, eq, isNull } from "drizzle-orm";
import { database } from "@/db/client";
import { internalNotifications, webPushOutbox, webPushSubscriptions } from "@/db/schema";
import { getWebPushServerConfig } from "@/server/web-push-config";

type DatabaseTransaction = Parameters<Parameters<ReturnType<typeof database>["transaction"]>[0]>[0];

const DELIVERY_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Inserts the private inbox event and its generic, delayed push deliveries atomically. */
export async function insertNotificationWithPush(
  tx: DatabaseTransaction,
  values: typeof internalNotifications.$inferInsert,
) {
  const [notice] = await tx.insert(internalNotifications).values(values).onConflictDoNothing().returning({
    id: internalNotifications.id,
    recipientUserId: internalNotifications.recipientUserId,
    createdAt: internalNotifications.createdAt,
  });
  if (!notice || !getWebPushServerConfig()) return notice;

  const subscriptions = await tx.select({ id: webPushSubscriptions.id }).from(webPushSubscriptions)
    .where(and(
      eq(webPushSubscriptions.userId, notice.recipientUserId),
      isNull(webPushSubscriptions.revokedAt),
    ));
  if (!subscriptions.length) return notice;

  const expiresAt = new Date((notice.createdAt ?? new Date()).getTime() + DELIVERY_WINDOW_MS);
  await tx.insert(webPushOutbox).values(subscriptions.map(({ id }) => ({
    notificationId: notice.id,
    subscriptionId: id,
    expiresAt,
  }))).onConflictDoNothing();
  return notice;
}
