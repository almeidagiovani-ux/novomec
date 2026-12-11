import { and, count, desc, eq, inArray, isNull } from "drizzle-orm";
import { database } from "@/db/client";
import {
  commitmentEvents,
  conversationEvents,
  conversationMessages,
  internalNotifications,
  vacancyInterests,
} from "@/db/schema";
import { presentInternalNotification } from "@/domain/internal-notification";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const INTERNAL_NOTIFICATIONS_PAGE_SIZE = 100;

export async function listInternalNotifications(userId: string) {
  const db = database();
  const rows = await db.select({
    id: internalNotifications.id,
    kind: internalNotifications.kind,
    createdAt: internalNotifications.createdAt,
    readAt: internalNotifications.readAt,
    vacancyInterestId: internalNotifications.vacancyInterestId,
    conversationEventId: internalNotifications.conversationEventId,
    conversationMessageId: internalNotifications.conversationMessageId,
    commitmentEventId: internalNotifications.commitmentEventId,
  }).from(internalNotifications)
    .where(eq(internalNotifications.recipientUserId, userId))
    .orderBy(desc(internalNotifications.createdAt), desc(internalNotifications.id))
    .limit(INTERNAL_NOTIFICATIONS_PAGE_SIZE);

  const interestIds = rows.flatMap((row) => row.vacancyInterestId ? [row.vacancyInterestId] : []);
  const conversationEventIds = rows.flatMap((row) => row.conversationEventId ? [row.conversationEventId] : []);
  const messageIds = rows.flatMap((row) => row.conversationMessageId ? [row.conversationMessageId] : []);
  const commitmentEventIds = rows.flatMap((row) => row.commitmentEventId ? [row.commitmentEventId] : []);
  const [interestTargets, conversationTargets, messageTargets, commitmentTargets] = await Promise.all([
    interestIds.length ? db.select({ sourceId: vacancyInterests.id, targetId: vacancyInterests.vacancyId })
      .from(vacancyInterests).where(inArray(vacancyInterests.id, interestIds)) : [],
    conversationEventIds.length ? db.select({ sourceId: conversationEvents.id, targetId: conversationEvents.conversationId })
      .from(conversationEvents).where(inArray(conversationEvents.id, conversationEventIds)) : [],
    messageIds.length ? db.select({ sourceId: conversationMessages.id, targetId: conversationMessages.conversationId })
      .from(conversationMessages).where(inArray(conversationMessages.id, messageIds)) : [],
    commitmentEventIds.length ? db.select({ sourceId: commitmentEvents.id, targetId: commitmentEvents.commitmentId })
      .from(commitmentEvents).where(inArray(commitmentEvents.id, commitmentEventIds)) : [],
  ]);
  const targetMaps = [interestTargets, conversationTargets, messageTargets, commitmentTargets]
    .map((targets) => new Map(targets.map((target) => [target.sourceId, target.targetId])));

  return rows.flatMap((row) => {
    const sourceIndex = row.vacancyInterestId ? 0 : row.conversationEventId ? 1 : row.conversationMessageId ? 2 : 3;
    const sourceId = row.vacancyInterestId ?? row.conversationEventId ?? row.conversationMessageId ?? row.commitmentEventId;
    if (!sourceId) return [];
    const targetId = targetMaps[sourceIndex]?.get(sourceId);
    if (!targetId) return [];
    const presentation = presentInternalNotification(row.kind, targetId);
    if (!presentation.href) return [];
    return [{
      id: row.id,
      title: presentation.title,
      message: presentation.message,
      action: presentation.action,
      href: presentation.href,
      createdAt: row.createdAt,
      readAt: row.readAt,
      isRead: row.readAt !== null,
    }];
  });
}

export async function countUnreadNotifications(userId: string) {
  const [result] = await database().select({ value: count() }).from(internalNotifications)
    .where(and(eq(internalNotifications.recipientUserId, userId), isNull(internalNotifications.readAt)));
  return result?.value ?? 0;
}

export async function markNotificationReadForUser(userId: string, notificationId: string, now = new Date()) {
  if (!UUID.test(notificationId)) return false;
  const [updated] = await database().update(internalNotifications).set({ readAt: now })
    .where(and(
      eq(internalNotifications.id, notificationId),
      eq(internalNotifications.recipientUserId, userId),
      isNull(internalNotifications.readAt),
    ))
    .returning({ id: internalNotifications.id });
  return Boolean(updated);
}

export async function markAllNotificationsReadForUser(userId: string, now = new Date()) {
  const updated = await database().update(internalNotifications).set({ readAt: now })
    .where(and(eq(internalNotifications.recipientUserId, userId), isNull(internalNotifications.readAt)))
    .returning({ id: internalNotifications.id });
  return updated.length;
}
