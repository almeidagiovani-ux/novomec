import { eq, or } from "drizzle-orm";
import { database } from "@/db/client";
import {
  availabilityExceptions, availabilityWindows, commitments, conversationMessages, establishments,
  profiles, shiftReports, termsAcceptances, users, vacancies, vacancyInterests, workerFunctions,
} from "@/db/schema";

export async function exportAccountData(userId: string) {
  return database().transaction(async (tx) => {
    const [account] = await tx.select({
      name: users.name, email: users.email, worker: users.worker, hirer: users.hirer, deletedAt: users.deletedAt,
    }).from(users).where(eq(users.id, userId)).limit(1);
    if (!account || account.deletedAt) return null;

    const [profile] = await tx.select({
      displayName: profiles.displayName, city: profiles.city, neighborhood: profiles.neighborhood,
      postalCode: profiles.postalCode, street: profiles.street, streetNumber: profiles.streetNumber,
      complement: profiles.complement, state: profiles.state, bio: profiles.bio, createdAt: profiles.createdAt,
    }).from(profiles).where(eq(profiles.userId, userId));
    const [establishment] = await tx.select().from(establishments).where(eq(establishments.userId, userId));
    const shifts = await tx.select({
      id: commitments.id, status: commitments.status, type: commitments.type, functionName: commitments.functionName,
      workDate: commitments.workDate, startsAt: commitments.startsAt, endsAt: commitments.endsAt,
      endsNextDay: commitments.endsNextDay, amountCents: commitments.amountCents, confirmedAt: commitments.confirmedAt,
    }).from(commitments).where(or(eq(commitments.hirerUserId, userId), eq(commitments.workerUserId, userId)));
    const interests = await tx.select({
      vacancyId: vacancyInterests.vacancyId, status: vacancyInterests.status,
      createdAt: vacancyInterests.createdAt, updatedAt: vacancyInterests.updatedAt,
    }).from(vacancyInterests).where(eq(vacancyInterests.workerUserId, userId));
    const reports = await tx.select({
      commitmentId: shiftReports.commitmentId, side: shiftReports.side, attendance: shiftReports.attendance,
      punctuality: shiftReports.punctuality, asAgreed: shiftReports.asAgreed, payment: shiftReports.payment,
      paymentDueDate: shiftReports.paymentDueDate, paymentAnsweredAt: shiftReports.paymentAnsweredAt,
      functionAsAnnounced: shiftReports.functionAsAnnounced, conditionsRespected: shiftReports.conditionsRespected,
      privateComment: shiftReports.privateComment, submittedAt: shiftReports.submittedAt,
    }).from(shiftReports).where(eq(shiftReports.authorUserId, userId));
    const messages = await tx.select({
      conversationId: conversationMessages.conversationId, body: conversationMessages.body, createdAt: conversationMessages.createdAt,
    }).from(conversationMessages).where(eq(conversationMessages.senderUserId, userId));

    return {
      version: 1, exportedAt: new Date().toISOString(),
      account: { name: account.name, email: account.email, worker: account.worker, hirer: account.hirer },
      profile: profile ?? null, establishment: establishment ?? null,
      functions: await tx.select().from(workerFunctions).where(eq(workerFunctions.userId, userId)),
      availability: await tx.select().from(availabilityWindows).where(eq(availabilityWindows.userId, userId)),
      availabilityExceptions: await tx.select().from(availabilityExceptions).where(eq(availabilityExceptions.userId, userId)),
      vacancies: await tx.select().from(vacancies).where(eq(vacancies.ownerUserId, userId)),
      interests, commitments: shifts, reports, messages,
      terms: await tx.select({ version: termsAcceptances.version, acceptedAt: termsAcceptances.acceptedAt })
        .from(termsAcceptances).where(eq(termsAcceptances.userId, userId)),
    };
  }, { accessMode: "read only", isolationLevel: "repeatable read" });
}
