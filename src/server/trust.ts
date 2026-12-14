// Recorte T: relatos pós-turno. Autorização sempre no servidor: só as duas partes do
// compromisso leem ou escrevem, e o relato do outro lado só aparece depois da revelação.

import { and, eq, inArray, or } from "drizzle-orm";
import { database } from "@/db/client";
import { commitmentEvents, commitments, shiftReportContests, shiftReports } from "@/db/schema";
import { saoPauloDate } from "@/domain/app-shell";
import {
  TRUST_FORMULA_VERSION, canAnswerPendingPayment, canContest, contestAnchor, contestDeadline, getWorkEnd, hirerOutcome, isLateCancellation,
  raterWeight, rankingScore, reportPhase, reportStatusView, reportWindow, revealedAt, validateHirerReport, validateWorkerReport,
  workerOutcome, type HirerCounts, type ReportSide, type TrustEvidence, type WorkerCounts,
} from "@/domain/trust";

type ReportRow = typeof shiftReports.$inferSelect;
type ContestRow = typeof shiftReportContests.$inferSelect;
type CommitmentRow = typeof commitments.$inferSelect;

function sideOf(commitment: Pick<CommitmentRow, "hirerUserId" | "workerUserId">, userId: string): ReportSide | null {
  if (commitment.hirerUserId === userId) return "contratante";
  if (commitment.workerUserId === userId) return "trabalhador";
  return null;
}

/** Visão segura de um relato para a outra parte: nunca inclui o comentário privado. */
function publicReport(report: ReportRow) {
  return {
    id: report.id,
    side: report.side,
    attendance: report.attendance,
    punctuality: report.punctuality,
    asAgreed: report.asAgreed,
    payment: report.payment,
    paymentDueDate: report.paymentDueDate,
    functionAsAnnounced: report.functionAsAnnounced,
    conditionsRespected: report.conditionsRespected,
    submittedAt: report.submittedAt,
  };
}

function revealInfo(commitment: CommitmentRow, reports: ReportRow[], now: Date) {
  const window = reportWindow(commitment);
  if (!window) return null;
  const hirer = reports.find((item) => item.side === "contratante") ?? null;
  const worker = reports.find((item) => item.side === "trabalhador") ?? null;
  const at = revealedAt({ hirerSubmittedAt: hirer?.submittedAt ?? null, workerSubmittedAt: worker?.submittedAt ?? null, closesAt: window.closesAt });
  return { window, hirer, worker, revealedAt: at, revealed: now >= at };
}

/** Tudo o que a tela de relato precisa, do ponto de vista de quem está logado. */
export async function getReportContext(userId: string, commitmentId: string, now = new Date()) {
  const db = database();
  const [commitment] = await db.select().from(commitments).where(eq(commitments.id, commitmentId)).limit(1);
  if (!commitment) return null;
  const side = sideOf(commitment, userId);
  if (!side) return null;
  const reports = await db.select().from(shiftReports).where(eq(shiftReports.commitmentId, commitment.id));
  const contests = reports.length
    ? await db.select().from(shiftReportContests).where(inArray(shiftReportContests.reportId, reports.map((item) => item.id)))
    : [];
  const phase = reportPhase(commitment, now);
  const info = revealInfo(commitment, reports, now);
  const mine = reports.find((item) => item.authorUserId === userId) ?? null;
  const theirs = reports.find((item) => item.authorUserId !== userId) ?? null;
  const aboutMe = theirs;
  const contestAboutMe = aboutMe ? contests.find((item) => item.reportId === aboutMe.id) ?? null : null;
  const contestOnMine = mine ? contests.find((item) => item.reportId === mine.id) ?? null : null;
  const revealed = Boolean(info?.revealed);
  const today = saoPauloDate(now);
  // A janela de contestação recomeça quando um "Não pagou" respondido depois fica visível.
  const contestFrom = info && aboutMe ? contestAnchor(info.revealedAt, aboutMe) : info?.revealedAt ?? null;
  return {
    commitment: {
      id: commitment.id, status: commitment.status, functionName: commitment.functionName, functionSlug: commitment.functionSlug,
      workDate: commitment.workDate, startsAt: commitment.startsAt.slice(0, 5), endsAt: commitment.endsAt.slice(0, 5), endsNextDay: commitment.endsNextDay,
      workplaceLabel: commitment.workplaceLabel, amountCents: commitment.amountCents,
      counterpartName: side === "contratante" ? commitment.workerDisplayName : commitment.establishmentName,
    },
    side,
    counterpartId: side === "contratante" ? commitment.workerUserId : commitment.hirerUserId,
    phase,
    window: info?.window ?? null,
    revealed,
    revealedAt: info?.revealedAt ?? null,
    /** O meu relato, inteiro (inclusive o meu comentário privado). */
    mine: mine ? { ...publicReport(mine), privateComment: mine.privateComment } : null,
    /** O relato do outro lado só depois da revelação, sem comentário privado. */
    theirs: revealed && theirs && !theirs.invalidatedAt ? publicReport(theirs) : null,
    theirsRemoved: Boolean(revealed && theirs?.invalidatedAt),
    theirsSubmitted: Boolean(theirs),
    contestAboutMe: contestAboutMe ? { status: contestAboutMe.status, createdAt: contestAboutMe.createdAt } : null,
    contestOnMine: contestOnMine ? { status: contestOnMine.status, createdAt: contestOnMine.createdAt } : null,
    canContest: Boolean(revealed && aboutMe && !aboutMe.invalidatedAt && info && canContest({
      report: { side: aboutMe.side, attendance: aboutMe.attendance, payment: aboutMe.payment, subjectUserId: aboutMe.subjectUserId },
      userId, revealed: contestFrom ?? info.revealedAt, now, alreadyContested: Boolean(contestAboutMe),
    })),
    contestDeadline: contestFrom ? contestDeadline(contestFrom) : null,
    canAnswerPayment: Boolean(mine && canAnswerPendingPayment(mine, today)),
    status: reportStatusView({ phase, mineSubmitted: Boolean(mine), revealed, contestOpen: contests.some((item) => item.status === "aberta") }),
  };
}

/** Contrapartes distintas do autor, no mesmo lado, em turnos confirmados que terminaram antes deste aceite. */
async function priorDistinctCounterparts(userId: string, side: ReportSide, before: Date, excludeCommitmentId: string) {
  const rows = await database().select({
    id: commitments.id, hirerUserId: commitments.hirerUserId, workerUserId: commitments.workerUserId,
    workDate: commitments.workDate, startsAt: commitments.startsAt, endsAt: commitments.endsAt, endsNextDay: commitments.endsNextDay,
  }).from(commitments).where(and(
    eq(commitments.status, "confirmado"),
    side === "contratante" ? eq(commitments.hirerUserId, userId) : eq(commitments.workerUserId, userId),
  ));
  const counterparts = new Set<string>();
  for (const row of rows) {
    if (row.id === excludeCommitmentId) continue;
    const end = getWorkEnd(row);
    if (end && end < before) counterparts.add(side === "contratante" ? row.workerUserId : row.hirerUserId);
  }
  return counterparts.size;
}

export type ReportResult = { ok: true } | { ok: false; errors: Record<string, string> };

export async function submitReport(userId: string, commitmentId: string, raw: Record<string, unknown>, now = new Date()): Promise<ReportResult> {
  const db = database();
  const [commitment] = await db.select().from(commitments).where(eq(commitments.id, commitmentId)).limit(1);
  const side = commitment ? sideOf(commitment, userId) : null;
  if (!commitment || !side) return { ok: false, errors: { form: "Este compromisso não está disponível para a sua conta." } };
  const phase = reportPhase(commitment, now);
  if (phase === "aguardando") return { ok: false, errors: { form: "O relato abre 2 horas depois do fim do turno." } };
  if (phase !== "aberto") return { ok: false, errors: { form: "O prazo para relatar este turno terminou." } };
  const validation = side === "contratante" ? validateHirerReport(raw) : validateWorkerReport(raw, saoPauloDate(now));
  if (!validation.ok) return validation;
  const weight = raterWeight(await priorDistinctCounterparts(userId, side, commitment.confirmedAt ?? commitment.createdAt, commitment.id));
  const value = validation.value;
  const inserted = await db.insert(shiftReports).values({
    commitmentId: commitment.id,
    authorUserId: userId,
    subjectUserId: side === "contratante" ? commitment.workerUserId : commitment.hirerUserId,
    side,
    ...("attendance" in value
      ? { attendance: value.attendance, punctuality: value.punctuality, asAgreed: value.asAgreed }
      : { payment: value.payment, paymentDueDate: value.paymentDueDate, functionAsAnnounced: value.functionAsAnnounced, conditionsRespected: value.conditionsRespected }),
    privateComment: value.privateComment,
    raterWeight: weight,
    formulaVersion: TRUST_FORMULA_VERSION,
    submittedAt: now,
  }).onConflictDoNothing({ target: [shiftReports.commitmentId, shiftReports.authorUserId] }).returning({ id: shiftReports.id });
  if (!inserted.length) return { ok: false, errors: { form: "Você já enviou o relato deste turno. Ele não pode ser alterado." } };
  return { ok: true };
}

/** Responde o pagamento que estava "ainda não venceu", uma única vez, a partir do vencimento. */
export async function answerPendingPayment(userId: string, commitmentId: string, payment: unknown, now = new Date()): Promise<ReportResult> {
  if (payment !== "sim" && payment !== "nao") return { ok: false, errors: { payment: "Diga se o pagamento saiu como combinado." } };
  const today = saoPauloDate(now);
  const [report] = await database().select({ payment: shiftReports.payment, paymentDueDate: shiftReports.paymentDueDate }).from(shiftReports)
    .where(and(eq(shiftReports.commitmentId, commitmentId), eq(shiftReports.authorUserId, userId), eq(shiftReports.side, "trabalhador"))).limit(1);
  if (!report || !canAnswerPendingPayment(report, today)) {
    return { ok: false, errors: { payment: report?.payment === "ainda_nao_venceu" ? "O pagamento só pode ser respondido a partir da data combinada." : "Não há pagamento pendente para responder neste turno." } };
  }
  // A condição repete "ainda não venceu": dois envios simultâneos gravam só uma resposta.
  const updated = await database().update(shiftReports).set({ payment, paymentAnsweredAt: now }).where(and(
    eq(shiftReports.commitmentId, commitmentId), eq(shiftReports.authorUserId, userId), eq(shiftReports.payment, "ainda_nao_venceu"),
  )).returning({ id: shiftReports.id });
  if (!updated.length) return { ok: false, errors: { payment: "Este pagamento já foi respondido." } };
  return { ok: true };
}

export async function contestReport(userId: string, commitmentId: string, reasonValue: unknown, now = new Date()): Promise<ReportResult> {
  const reason = typeof reasonValue === "string" ? reasonValue.trim() : "";
  if (reason.length < 10 || reason.length > 500) return { ok: false, errors: { reason: "Explique em 10 a 500 caracteres o que aconteceu." } };
  const context = await getReportContext(userId, commitmentId, now);
  if (!context || !context.canContest) return { ok: false, errors: { reason: "Este relato não pode ser contestado agora." } };
  const [report] = await database().select({ id: shiftReports.id }).from(shiftReports)
    .where(and(eq(shiftReports.commitmentId, commitmentId), eq(shiftReports.subjectUserId, userId))).limit(1);
  if (!report) return { ok: false, errors: { reason: "Relato não encontrado." } };
  const inserted = await database().insert(shiftReportContests).values({ reportId: report.id, contesterUserId: userId, reason, createdAt: now })
    .onConflictDoNothing({ target: shiftReportContests.reportId }).returning({ id: shiftReportContests.id });
  if (!inserted.length) return { ok: false, errors: { reason: "Este relato já foi contestado." } };
  return { ok: true };
}

/** Compromissos confirmados com relato aberto que esta conta ainda não enviou. */
export async function listPendingReports(userId: string, now = new Date()) {
  const db = database();
  const rows = await db.select({
    id: commitments.id, status: commitments.status, workDate: commitments.workDate, startsAt: commitments.startsAt,
    endsAt: commitments.endsAt, endsNextDay: commitments.endsNextDay, functionName: commitments.functionName,
  }).from(commitments).where(and(eq(commitments.status, "confirmado"), or(eq(commitments.hirerUserId, userId), eq(commitments.workerUserId, userId))));
  const open = rows.filter((row) => reportPhase(row, now) === "aberto");
  if (!open.length) return [];
  const sent = await db.select({ commitmentId: shiftReports.commitmentId }).from(shiftReports)
    .where(and(eq(shiftReports.authorUserId, userId), inArray(shiftReports.commitmentId, open.map((row) => row.id))));
  const done = new Set(sent.map((row) => row.commitmentId));
  return open.filter((row) => !done.has(row.id));
}

/** Estado do relato por compromisso, para a agenda. */
export async function reportStatusesFor(userId: string, items: { id: string; status: string; workDate: string; startsAt: string; endsAt: string; endsNextDay: boolean }[], now = new Date()) {
  const confirmed = items.filter((item) => item.status === "confirmado");
  if (!confirmed.length) return new Map<string, ReturnType<typeof reportStatusView>>();
  const db = database();
  const reports = await db.select().from(shiftReports).where(inArray(shiftReports.commitmentId, confirmed.map((item) => item.id)));
  const contests = reports.length ? await db.select().from(shiftReportContests).where(inArray(shiftReportContests.reportId, reports.map((item) => item.id))) : [];
  const result = new Map<string, ReturnType<typeof reportStatusView>>();
  for (const item of confirmed) {
    const own = reports.filter((report) => report.commitmentId === item.id);
    const window = reportWindow(item);
    if (!window) continue;
    const hirer = own.find((report) => report.side === "contratante");
    const worker = own.find((report) => report.side === "trabalhador");
    const revealed = now >= revealedAt({ hirerSubmittedAt: hirer?.submittedAt ?? null, workerSubmittedAt: worker?.submittedAt ?? null, closesAt: window.closesAt });
    result.set(item.id, reportStatusView({
      phase: reportPhase(item, now),
      mineSubmitted: own.some((report) => report.authorUserId === userId),
      revealed,
      contestOpen: contests.some((contest) => contest.status === "aberta" && own.some((report) => report.id === contest.reportId)),
    }));
  }
  return result;
}

export type TrustSummary = {
  worker: WorkerCounts;
  hirer: HirerCounts & { lateCancels: number };
  workerEvidence: TrustEvidence[];
  hirerEvidence: TrustEvidence[];
};

function emptySummary(): TrustSummary {
  return { worker: { confirmed: 0, present: 0, notices: 0, absences: 0 }, hirer: { hires: 0, paidAsAgreed: 0, paymentRated: 0, lateCancels: 0 }, workerEvidence: [], hirerEvidence: [] };
}

/**
 * Contagens e evidências por conta, reconstruídas dos registros (sem tabela de agregado).
 * Só entram relatos revelados; contestação aberta ou removida tira o relato do cálculo.
 */
export async function trustSummaries(userIds: readonly string[], now = new Date()) {
  const result = new Map<string, TrustSummary>(userIds.map((id) => [id, emptySummary()]));
  if (!userIds.length) return result;
  const db = database();
  const ids = [...new Set(userIds)];
  const rows = await db.select().from(commitments).where(and(
    inArray(commitments.status, ["confirmado", "cancelado_antes_inicio"]),
    or(inArray(commitments.workerUserId, ids), inArray(commitments.hirerUserId, ids)),
  ));
  if (!rows.length) return result;
  const commitmentIds = rows.map((row) => row.id);
  const [reports, events] = await Promise.all([
    db.select().from(shiftReports).where(inArray(shiftReports.commitmentId, commitmentIds)),
    db.select().from(commitmentEvents).where(and(inArray(commitmentEvents.commitmentId, commitmentIds), inArray(commitmentEvents.type, ["cancelado_pelo_contratante", "cancelado_pelo_profissional"]))),
  ]);
  const contests: ContestRow[] = reports.length ? await db.select().from(shiftReportContests).where(inArray(shiftReportContests.reportId, reports.map((item) => item.id))) : [];
  const excluded = new Set(contests.filter((item) => item.status !== "mantido").map((item) => item.reportId));

  for (const commitment of rows) {
    const worker = result.get(commitment.workerUserId);
    const hirer = result.get(commitment.hirerUserId);
    if (commitment.status === "cancelado_antes_inicio") {
      const cancel = events.find((event) => event.commitmentId === commitment.id);
      if (!cancel || !isLateCancellation(commitment, cancel.createdAt)) continue;
      if (cancel.type === "cancelado_pelo_profissional" && worker) {
        worker.worker.notices += 1;
        worker.workerEvidence.push({ authorUserId: commitment.hirerUserId, at: cancel.createdAt, outcome: 0.5, raterWeight: 0.5, functionSlug: commitment.functionSlug });
      }
      if (cancel.type === "cancelado_pelo_contratante" && hirer) hirer.hirer.lateCancels += 1;
      continue;
    }
    const end = getWorkEnd(commitment);
    if (!end || end > now) continue;
    if (worker) worker.worker.confirmed += 1;
    if (hirer) hirer.hirer.hires += 1;
    const own = reports.filter((report) => report.commitmentId === commitment.id);
    const info = revealInfo(commitment, own, now);
    if (!info?.revealed) continue;
    for (const report of own) {
      if (report.invalidatedAt || excluded.has(report.id)) continue;
      if (report.side === "contratante" && worker) {
        if (report.attendance === "compareceu") worker.worker.present += 1;
        if (report.attendance === "avisou") worker.worker.notices += 1;
        if (report.attendance === "faltou") worker.worker.absences += 1;
        worker.workerEvidence.push({ authorUserId: report.authorUserId, at: report.submittedAt, outcome: workerOutcome(report), raterWeight: report.raterWeight, functionSlug: commitment.functionSlug });
      }
      if (report.side === "trabalhador" && hirer) {
        if (report.payment === "sim" || report.payment === "nao") hirer.hirer.paymentRated += 1;
        if (report.payment === "sim") hirer.hirer.paidAsAgreed += 1;
        hirer.hirerEvidence.push({ authorUserId: report.authorUserId, at: report.submittedAt, outcome: hirerOutcome(report), raterWeight: report.raterWeight });
      }
    }
  }
  return result;
}

export function workerRanking(summary: TrustSummary | undefined, functionSlug?: string) {
  return rankingScore(summary?.workerEvidence ?? [], functionSlug);
}
