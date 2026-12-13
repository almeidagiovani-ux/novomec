import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { database } from "@/db/client";
import { abuseReports, commitments, conversationEvents, conversations, moderationActions, moderationNotices, phoneShareConsents, sessions, shiftReportContests, shiftReports, users, vacancies, webPushSubscriptions } from "@/db/schema";
import { isModerationAdmin, moderationNoticeText, type ContestDecision } from "@/domain/moderation";
import { expectedAction } from "@/domain/abuse";

const adminColumns = {
  email: users.email,
  admin: users.admin,
  demo: users.demo,
  suspendedAt: users.suspendedAt,
  deletedAt: users.deletedAt,
};
const otherReport = alias(shiftReports, "other_report");

export async function canModerate(userId: string) {
  if (!process.env.ADMIN_EMAILS) return false;
  const [account] = await database().select(adminColumns).from(users).where(eq(users.id, userId)).limit(1);
  return isModerationAdmin(account, process.env.ADMIN_EMAILS);
}

export async function listOpenContests(userId: string) {
  if (!await canModerate(userId)) return null;
  const involved = sql<boolean>`${shiftReports.authorUserId} = ${userId} or ${shiftReports.subjectUserId} = ${userId}`;
  const facts = <T extends typeof shiftReports | typeof otherReport>(report: T) => ({
    id: report.id,
    attendance: report.attendance,
    punctuality: report.punctuality,
    asAgreed: report.asAgreed,
    payment: report.payment,
    functionAsAnnounced: report.functionAsAnnounced,
    conditionsRespected: report.conditionsRespected,
  });
  return database().select({
    id: shiftReportContests.id,
    reason: sql<string | null>`case when ${involved} then null else ${shiftReportContests.reason} end`,
    createdAt: shiftReportContests.createdAt,
    side: shiftReports.side,
    workDate: commitments.workDate,
    functionName: commitments.functionName,
    involved,
    contestedReport: facts(shiftReports),
    counterpartReport: facts(otherReport),
  })
    .from(shiftReportContests)
    .innerJoin(shiftReports, eq(shiftReports.id, shiftReportContests.reportId))
    .innerJoin(commitments, eq(commitments.id, shiftReports.commitmentId))
    .leftJoin(otherReport, and(
      eq(otherReport.commitmentId, shiftReports.commitmentId),
      eq(otherReport.authorUserId, shiftReports.subjectUserId),
    ))
    .where(eq(shiftReportContests.status, "aberta"))
    .orderBy(asc(shiftReportContests.createdAt), asc(shiftReportContests.id))
    .limit(50);
}

export async function decideContest(userId: string, decision: ContestDecision) {
  if (!process.env.ADMIN_EMAILS) return "forbidden";
  return database().transaction(async (tx) => {
    const [account] = await tx.select(adminColumns).from(users).where(eq(users.id, userId)).for("share");
    if (!isModerationAdmin(account, process.env.ADMIN_EMAILS)) return "forbidden";
    const [contest] = await tx.select({
      reportId: shiftReports.id,
      author: shiftReports.authorUserId,
      subject: shiftReports.subjectUserId,
    }).from(shiftReportContests)
      .innerJoin(shiftReports, eq(shiftReports.id, shiftReportContests.reportId))
      .where(eq(shiftReportContests.id, decision.id))
      .for("update", { of: shiftReportContests });
    if (!contest) return "unavailable";
    if (contest.author === userId || contest.subject === userId) return "involved";

    const now = new Date();
    const [updated] = await tx.update(shiftReportContests).set({
      status: decision.status,
      decidedAt: now,
      decidedByUserId: userId,
      decisionReason: decision.reason,
    }).where(and(eq(shiftReportContests.id, decision.id), eq(shiftReportContests.status, "aberta")))
      .returning({ id: shiftReportContests.id });
    if (!updated) return "unavailable";

    const [action] = await tx.insert(moderationActions).values({
      adminUserId: userId,
      action: decision.status === "mantido" ? "manter_relato" : "invalidar_relato",
      targetKind: "contestacao",
      targetId: contest.reportId,
      affectedUserId: contest.subject,
      contestId: updated.id,
      reason: decision.reason,
      createdAt: now,
    }).returning({ id: moderationActions.id });
    await tx.insert(moderationNotices).values([contest.author, contest.subject].map((recipientUserId) => ({
      recipientUserId,
      moderationActionId: action!.id,
      message: moderationNoticeText[decision.status],
      createdAt: now,
    })));
    return "saved";
  });
}

export async function listOpenAbuseReports(userId: string) {
  if (!await canModerate(userId)) return null;
  const involved = sql<boolean>`${abuseReports.reporterUserId} = ${userId} or coalesce(${abuseReports.targetUserId} = ${userId}, false)`;
  return database().select({
    id: abuseReports.id, kind: abuseReports.targetKind, target: abuseReports.targetId, reason: abuseReports.reason,
    details: sql<string | null>`case when ${involved} then null else ${abuseReports.details} end`,
    excerpt: sql<string | null>`case when ${involved} then null else ${abuseReports.excerpt} end`,
    createdAt: abuseReports.createdAt, involved,
  }).from(abuseReports).where(eq(abuseReports.status, "aberta"))
    .orderBy(asc(abuseReports.createdAt), asc(abuseReports.id)).limit(50);
}

const abuseNotice = {
  ocultar_vaga: "A moderação ocultou uma publicação após analisar uma denúncia.",
  suspender_conta: "A moderação suspendeu o acesso à sua conta após analisar uma denúncia.",
  encerrar_conversa: "A moderação encerrou uma conversa após analisar uma denúncia.",
  invalidar_relato: "A moderação retirou um relato após analisar uma denúncia.",
};

export async function decideAbuseReport(userId: string, id: string, resolution: "apply" | "dismiss", reason: string) {
  if (!process.env.ADMIN_EMAILS) return "forbidden";
  return database().transaction(async (tx) => {
    const [account] = await tx.select(adminColumns).from(users).where(eq(users.id, userId)).for("share");
    if (!isModerationAdmin(account, process.env.ADMIN_EMAILS)) return "forbidden";
    const [report] = await tx.select().from(abuseReports)
      .where(and(eq(abuseReports.id, id), eq(abuseReports.status, "aberta"))).for("update");
    if (!report) return "unavailable";
    if (report.reporterUserId === userId || report.targetUserId === userId) return "involved";
    const now = new Date();
    const action = expectedAction[report.targetKind];
    const recipients = new Map([[report.reporterUserId, "A moderação analisou e encerrou sua denúncia."]]);
    if (resolution === "apply") {
      const target = report.targetUserId;
      if (!target) return "unavailable";
      if (action === "ocultar_vaga") {
        const [updated] = await tx.update(vacancies).set({ hiddenAt: now })
          .where(and(eq(vacancies.id, report.targetId), eq(vacancies.ownerUserId, target))).returning({ id: vacancies.id });
        if (!updated) return "unavailable";
      } else if (action === "suspender_conta") {
        const [updated] = await tx.update(users).set({ suspendedAt: now })
          .where(and(eq(users.id, target), isNull(users.deletedAt))).returning({ id: users.id });
        if (!updated) return "unavailable";
        await tx.delete(sessions).where(eq(sessions.userId, target));
        await tx.delete(webPushSubscriptions).where(eq(webPushSubscriptions.userId, target));
        await tx.update(phoneShareConsents).set({ revokedAt: now })
          .where(and(eq(phoneShareConsents.ownerUserId, target), isNull(phoneShareConsents.revokedAt)));
      } else if (action === "encerrar_conversa") {
        const [updated] = await tx.update(conversations).set({ status: "encerrada", updatedAt: now })
          .where(and(eq(conversations.id, report.targetId), inArray(conversations.status, ["solicitada", "aceita"])))
          .returning({ id: conversations.id });
        if (!updated) return "unavailable";
        await tx.insert(conversationEvents).values({ conversationId: updated.id, actorUserId: userId, type: "encerrada", createdAt: now })
          .onConflictDoNothing();
        await tx.update(phoneShareConsents).set({ revokedAt: now })
          .where(and(eq(phoneShareConsents.conversationId, updated.id), isNull(phoneShareConsents.revokedAt)));
      } else {
        const [updated] = await tx.update(shiftReports).set({ invalidatedAt: now })
          .where(and(eq(shiftReports.id, report.targetId), eq(shiftReports.authorUserId, target))).returning({ id: shiftReports.id });
        if (!updated) return "unavailable";
      }
      recipients.set(target, abuseNotice[action]);
    }
    const [item] = await tx.insert(moderationActions).values({
      adminUserId: userId, action: resolution === "apply" ? action : "descartar_denuncia",
      targetKind: report.targetKind, targetId: report.targetId, affectedUserId: report.targetUserId,
      abuseReportId: report.id, reason, createdAt: now,
    }).returning({ id: moderationActions.id });
    if (!item) throw new Error("Moderation action could not be stored.");
    await tx.update(abuseReports).set({
      status: resolution === "apply" ? "resolvida" : "descartada", resolvedAt: now,
    }).where(eq(abuseReports.id, report.id));
    await tx.insert(moderationNotices).values([...recipients].map(([recipientUserId, message]) => ({
      moderationActionId: item.id, recipientUserId, message, createdAt: now,
    })));
    return "saved";
  });
}
