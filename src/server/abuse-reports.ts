import { and, count, desc, eq, gte, or } from "drizzle-orm";
import { database } from "@/db/client";
import { abuseReports, conversationMessages, conversations, profiles, users } from "@/db/schema";
import type { AbuseInput } from "@/domain/abuse";
import { getReportContext } from "@/server/trust";
import { getOpenVacancyById } from "@/server/vacancies";

export async function fileAbuseReport(actor: string, input: AbuseInput, includeExcerpt: boolean) {
  const db = database();
  return db.transaction(async (tx) => {
    const [account] = await tx.select({ demo: users.demo, deletedAt: users.deletedAt, suspendedAt: users.suspendedAt, hirer: users.hirer })
      .from(users).where(eq(users.id, actor)).for("update");
    if (!account || account.demo || account.deletedAt || account.suspendedAt) return false;
    const now = new Date();
    const [recent] = await tx.select({ total: count() }).from(abuseReports)
      .where(and(eq(abuseReports.reporterUserId, actor), gte(abuseReports.createdAt, new Date(now.getTime() - 3_600_000))));
    if (recent && recent.total >= 10) return false;
    let targetUserId: string | null = null;
    let excerpt: string | null = null;
    if (input.kind === "vaga") {
      targetUserId = (await getOpenVacancyById(input.id, now))?.ownerUserId ?? null;
    } else if (input.kind === "perfil" && account.hirer) {
      const [target] = await tx.select({ id: users.id }).from(users).innerJoin(profiles, eq(profiles.userId, users.id))
        .where(and(eq(users.id, input.id), eq(users.worker, true), eq(users.demo, false)));
      targetUserId = target?.id ?? null;
    } else if (input.kind === "conversa") {
      const [context] = await tx.select({ hirer: conversations.hirerUserId, worker: conversations.workerUserId }).from(conversations)
        .where(and(eq(conversations.id, input.id), or(eq(conversations.hirerUserId, actor), eq(conversations.workerUserId, actor))));
      if (context) {
        targetUserId = context.hirer === actor ? context.worker : context.hirer;
        if (includeExcerpt) {
          const messages = await tx.select({ body: conversationMessages.body, sender: conversationMessages.senderUserId }).from(conversationMessages)
            .where(eq(conversationMessages.conversationId, input.id))
            .orderBy(desc(conversationMessages.createdAt), desc(conversationMessages.id)).limit(3);
          excerpt = messages.reverse().map((message) => `${message.sender === actor ? "Quem denunciou" : "Outra parte"} — ${message.body.slice(0, 500)}`).join("\n") || null;
        }
      }
    } else if (input.kind === "relato") {
      // The form sends the commitment ID. Resolve the visible report and author on the server.
      const context = await getReportContext(actor, input.id, now);
      if (context?.theirs) {
        return (await tx.insert(abuseReports).values({
          reporterUserId: actor, targetUserId: context.counterpartId, targetKind: input.kind, targetId: context.theirs.id,
          reason: input.reason, details: input.details, createdAt: now,
        }).onConflictDoNothing().returning({ id: abuseReports.id })).length > 0;
      }
    }
    if (!targetUserId || targetUserId === actor) return false;
    return (await tx.insert(abuseReports).values({
      reporterUserId: actor, targetUserId, targetKind: input.kind, targetId: input.id,
      reason: input.reason, details: input.details, excerpt, createdAt: now,
    }).onConflictDoNothing().returning({ id: abuseReports.id })).length > 0;
  });
}
