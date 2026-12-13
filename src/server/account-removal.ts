import { and, eq, inArray, or } from "drizzle-orm";
import { database } from "@/db/client";
import * as schema from "@/db/schema";

const removed = "Conta excluída";
const erased = "Mensagem removida após a exclusão da conta.";

export async function removeAccount(userId: string) {
  return database().transaction(async (tx) => {
    const [account] = await tx.select({ id: schema.users.id, deletedAt: schema.users.deletedAt }).from(schema.users)
      .where(and(eq(schema.users.id, userId), eq(schema.users.demo, false))).for("update");
    if (!account || account.deletedAt) return false;
    const now = new Date();
    const [profile] = await tx.select({ photo: schema.profiles.photoKey }).from(schema.profiles)
      .where(eq(schema.profiles.userId, userId)).for("update");

    await tx.update(schema.users).set({
      name: null, email: null, emailVerified: null, image: null, worker: false, hirer: false, admin: false, deletedAt: now,
    }).where(eq(schema.users.id, userId));
    await tx.delete(schema.sessions).where(eq(schema.sessions.userId, userId));
    await tx.delete(schema.accounts).where(eq(schema.accounts.userId, userId));
    await tx.delete(schema.webPushSubscriptions).where(eq(schema.webPushSubscriptions.userId, userId));
    await tx.delete(schema.privatePhoneContacts).where(eq(schema.privatePhoneContacts.userId, userId));
    await tx.delete(schema.termsAcceptances).where(eq(schema.termsAcceptances.userId, userId));
    await tx.delete(schema.profiles).where(eq(schema.profiles.userId, userId));
    await tx.delete(schema.establishments).where(eq(schema.establishments.userId, userId));
    await tx.delete(schema.workerFunctions).where(eq(schema.workerFunctions.userId, userId));
    await tx.delete(schema.availabilityWindows).where(eq(schema.availabilityWindows.userId, userId));
    await tx.delete(schema.availabilityExceptions).where(eq(schema.availabilityExceptions.userId, userId));
    await tx.delete(schema.internalNotifications).where(eq(schema.internalNotifications.recipientUserId, userId));
    await tx.delete(schema.moderationNotices).where(eq(schema.moderationNotices.recipientUserId, userId));
    await tx.delete(schema.vacancyActionLimits).where(eq(schema.vacancyActionLimits.userId, userId));
    await tx.update(schema.vacancies).set({ status: "cancelada", updatedAt: now })
      .where(and(eq(schema.vacancies.ownerUserId, userId), eq(schema.vacancies.status, "aberta")));
    await tx.update(schema.vacancies).set({
      title: "Vaga de conta excluída", description: "Dados da publicação removidos.", establishmentName: removed,
      workplaceAddress: null, latitude: null, longitude: null, hiddenAt: now, city: "Local removido", neighborhood: "Local removido",
    }).where(eq(schema.vacancies.ownerUserId, userId));
    await tx.update(schema.vacancyInterests).set({ status: "retirado", updatedAt: now })
      .where(and(eq(schema.vacancyInterests.workerUserId, userId), eq(schema.vacancyInterests.status, "ativo")));
    await tx.update(schema.commitments).set({ establishmentName: removed, workplaceLabel: "Local removido" })
      .where(eq(schema.commitments.hirerUserId, userId));
    await tx.update(schema.commitments).set({ workerDisplayName: removed }).where(eq(schema.commitments.workerUserId, userId));
    await tx.update(schema.conversationMessages).set({ body: erased }).where(eq(schema.conversationMessages.senderUserId, userId));
    await tx.update(schema.shiftReports).set({ privateComment: null, invalidatedAt: now }).where(eq(schema.shiftReports.authorUserId, userId));
    await tx.update(schema.shiftReportContests).set({ reason: "Texto removido após exclusão." })
      .where(eq(schema.shiftReportContests.contesterUserId, userId));
    await tx.update(schema.abuseReports).set({ details: null, excerpt: null })
      .where(or(eq(schema.abuseReports.reporterUserId, userId), eq(schema.abuseReports.targetUserId, userId)));

    const closed = await tx.update(schema.conversations).set({ status: "encerrada", updatedAt: now })
      .where(and(inArray(schema.conversations.status, ["solicitada", "aceita"]),
        or(eq(schema.conversations.hirerUserId, userId), eq(schema.conversations.workerUserId, userId))))
      .returning({ id: schema.conversations.id });
    if (closed.length) await tx.insert(schema.conversationEvents).values(closed.map(({ id }) => ({
      conversationId: id, actorUserId: userId, type: "encerrada" as const, createdAt: now,
    }))).onConflictDoNothing();
    await tx.delete(schema.phoneShareConsents).where(or(
      eq(schema.phoneShareConsents.ownerUserId, userId),
      inArray(schema.phoneShareConsents.conversationId, tx.select({ id: schema.conversations.id }).from(schema.conversations)
        .where(or(eq(schema.conversations.hirerUserId, userId), eq(schema.conversations.workerUserId, userId)))),
      inArray(schema.phoneShareConsents.commitmentId, tx.select({ id: schema.commitments.id }).from(schema.commitments)
        .where(or(eq(schema.commitments.hirerUserId, userId), eq(schema.commitments.workerUserId, userId)))),
    ));
    if (profile?.photo) {
      const { removeProfilePhoto } = await import("@/server/profile-photo");
      await removeProfilePhoto(profile.photo);
    }
    return true;
  });
}
