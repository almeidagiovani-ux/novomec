// Recorte T: confiança depois do turno (RENOVACAO_REV2 §6.4; decisões R2–R6 em docs/DECISIONS.md).
// Regras puras e determinísticas. A autorização e a gravação ficam em src/server/trust.ts.

import { getWorkStart } from "./commitment-rules.ts";

export const TRUST_FORMULA_VERSION = "d4-v1";
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** R3: abre 2 h depois do término congelado e fica aberto por 7 dias. */
export const REPORT_OPENS_AFTER_MS = 2 * HOUR;
export const REPORT_WINDOW_MS = 7 * DAY;
/** R4: contestação até 7 dias depois da revelação. */
export const CONTEST_WINDOW_MS = 7 * DAY;
/** R5: cancelamento a menos de 12 h do início conta como aviso para quem cancelou. */
export const LATE_CANCEL_MS = 12 * HOUR;
/** R6: a nota entra na ordenação só com relatos de 3 contrapartes diferentes. */
export const RANKING_MIN_COUNTERPARTS = 3;
/** Até 3 relatos mais recentes do mesmo par entram na nota (blueprint D4). */
export const PAIR_CAP = 3;

export type ReportSide = "contratante" | "trabalhador";
export type Attendance = "compareceu" | "avisou" | "faltou";
export type Punctuality = "sim" | "atrasou_pouco" | "atrasou_muito";
export type AsAgreed = "sim" | "em_parte" | "nao";
export type Payment = "sim" | "ainda_nao_venceu" | "nao";
export type YesNo = "sim" | "nao";
export type ContestStatus = "aberta" | "mantido" | "removido";

export const attendanceOptions: { value: Attendance; label: string }[] = [
  { value: "compareceu", label: "Compareceu" },
  { value: "avisou", label: "Avisou que não iria" },
  { value: "faltou", label: "Faltou sem avisar" },
];
export const punctualityOptions: { value: Punctuality; label: string }[] = [
  { value: "sim", label: "Sim" },
  { value: "atrasou_pouco", label: "Atrasou pouco" },
  { value: "atrasou_muito", label: "Atrasou muito" },
];
export const asAgreedOptions: { value: AsAgreed; label: string }[] = [
  { value: "sim", label: "Sim" },
  { value: "em_parte", label: "Em parte" },
  { value: "nao", label: "Não" },
];
export const paymentOptions: { value: Payment; label: string }[] = [
  { value: "sim", label: "Sim" },
  { value: "ainda_nao_venceu", label: "Ainda não venceu" },
  { value: "nao", label: "Não" },
];
export const yesNoOptions: { value: YesNo; label: string }[] = [
  { value: "sim", label: "Sim" },
  { value: "nao", label: "Não" },
];

export type ScheduledShift = { workDate: string; startsAt: string; endsAt: string; endsNextDay: boolean };

/** Fim congelado do turno, no fuso de São Paulo (sem horário de verão desde 2019). */
export function getWorkEnd(shift: ScheduledShift): Date | null {
  const start = getWorkStart(shift);
  if (!start || !/^([01]\d|2[0-3]):[0-5]\d/.test(shift.endsAt)) return null;
  const end = new Date(`${shift.workDate}T${shift.endsAt.slice(0, 5)}:00-03:00`);
  if (!Number.isFinite(end.valueOf())) return null;
  return shift.endsNextDay ? new Date(end.getTime() + DAY) : end;
}

export function reportWindow(shift: ScheduledShift): { opensAt: Date; closesAt: Date } | null {
  const end = getWorkEnd(shift);
  if (!end) return null;
  const opensAt = new Date(end.getTime() + REPORT_OPENS_AFTER_MS);
  return { opensAt, closesAt: new Date(opensAt.getTime() + REPORT_WINDOW_MS) };
}

export type ReportPhase = "nao_elegivel" | "aguardando" | "aberto" | "encerrado";

/** Só compromisso confirmado gera relato; cancelado antes do início não gera. */
export function reportPhase(commitment: ScheduledShift & { status: string }, now: Date): ReportPhase {
  if (commitment.status !== "confirmado") return "nao_elegivel";
  const window = reportWindow(commitment);
  if (!window) return "nao_elegivel";
  if (now < window.opensAt) return "aguardando";
  if (now >= window.closesAt) return "encerrado";
  return "aberto";
}

export type HirerReportInput = { attendance: Attendance; punctuality: Punctuality | null; asAgreed: AsAgreed | null };
export type WorkerReportInput = { payment: Payment; paymentDueDate: string | null; functionAsAnnounced: YesNo; conditionsRespected: YesNo };

const pick = <T extends string>(value: unknown, options: { value: T }[]): T | null =>
  typeof value === "string" && options.some((option) => option.value === value) ? value as T : null;

export type Validation<T> = { ok: true; value: T } | { ok: false; errors: Record<string, string> };

/** Contratante relata sobre o profissional. Pontualidade e combinado só se compareceu. */
export function validateHirerReport(raw: Record<string, unknown>): Validation<HirerReportInput & { privateComment: string | null }> {
  const errors: Record<string, string> = {};
  const attendance = pick(raw.attendance, attendanceOptions);
  if (!attendance) errors.attendance = "Diga se a pessoa compareceu.";
  let punctuality: Punctuality | null = null;
  let asAgreed: AsAgreed | null = null;
  if (attendance === "compareceu") {
    punctuality = pick(raw.punctuality, punctualityOptions);
    asAgreed = pick(raw.asAgreed, asAgreedOptions);
    if (!punctuality) errors.punctuality = "Diga se chegou no horário.";
    if (!asAgreed) errors.asAgreed = "Diga se fez o que foi combinado.";
  }
  const privateComment = cleanComment(raw.privateComment, errors);
  if (Object.keys(errors).length || !attendance) return { ok: false, errors };
  return { ok: true, value: { attendance, punctuality, asAgreed, privateComment } };
}

/** Profissional relata sobre o contratante. "Ainda não venceu" exige a data combinada. */
export function validateWorkerReport(raw: Record<string, unknown>, today: string): Validation<WorkerReportInput & { privateComment: string | null }> {
  const errors: Record<string, string> = {};
  const payment = pick(raw.payment, paymentOptions);
  const functionAsAnnounced = pick(raw.functionAsAnnounced, yesNoOptions);
  const conditionsRespected = pick(raw.conditionsRespected, yesNoOptions);
  if (!payment) errors.payment = "Diga se o pagamento saiu como combinado.";
  if (!functionAsAnnounced) errors.functionAsAnnounced = "Diga se a função era a anunciada.";
  if (!conditionsRespected) errors.conditionsRespected = "Diga se horário e condições foram respeitados.";
  let paymentDueDate: string | null = null;
  if (payment === "ainda_nao_venceu") {
    const value = typeof raw.paymentDueDate === "string" ? raw.paymentDueDate.trim() : "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(`${value}T12:00:00Z`))) errors.paymentDueDate = "Informe a data combinada para o pagamento.";
    else if (value <= today) errors.paymentDueDate = "A data do pagamento precisa ser depois de hoje. Se já venceu, responda Sim ou Não.";
    else paymentDueDate = value;
  }
  const privateComment = cleanComment(raw.privateComment, errors);
  if (Object.keys(errors).length || !payment || !functionAsAnnounced || !conditionsRespected) return { ok: false, errors };
  return { ok: true, value: { payment, paymentDueDate, functionAsAnnounced, conditionsRespected, privateComment } };
}

function cleanComment(value: unknown, errors: Record<string, string>) {
  const text = typeof value === "string" ? value.trim() : "";
  if (text.length > 500) errors.privateComment = "O comentário deve ter até 500 caracteres.";
  return text || null;
}

/** O pagamento pendente pode ser respondido depois do vencimento, uma vez. */
export function canAnswerPendingPayment(report: { payment: Payment | null; paymentDueDate: string | null }, today: string) {
  return report.payment === "ainda_nao_venceu" && report.paymentDueDate !== null && today >= report.paymentDueDate;
}

/**
 * Relato cego: revela quando os dois lados enviaram (na hora do segundo envio)
 * ou quando a janela de 7 dias fecha. Antes disso ninguém vê o relato do outro.
 */
export function revealedAt(input: { hirerSubmittedAt: Date | null; workerSubmittedAt: Date | null; closesAt: Date }): Date {
  if (input.hirerSubmittedAt && input.workerSubmittedAt) {
    return input.hirerSubmittedAt > input.workerSubmittedAt ? input.hirerSubmittedAt : input.workerSubmittedAt;
  }
  return input.closesAt;
}

export function isRevealed(input: { hirerSubmittedAt: Date | null; workerSubmittedAt: Date | null; closesAt: Date }, now: Date) {
  return now >= revealedAt(input);
}

/** Só os resultados graves podem ser contestados por quem os recebeu. */
export function isContestableOutcome(report: { side: ReportSide; attendance: Attendance | null; payment: Payment | null }) {
  return report.side === "contratante" ? report.attendance === "faltou" : report.payment === "nao";
}

export function contestDeadline(revealed: Date) {
  return new Date(revealed.getTime() + CONTEST_WINDOW_MS);
}

/**
 * Momento a partir do qual a contestação conta. Normalmente é a revelação; se o
 * "Não pagou" só foi respondido depois (pagamento que ainda não tinha vencido),
 * a janela de 7 dias começa quando essa resposta fica visível.
 */
export function contestAnchor(revealed: Date, report: { payment: Payment | null; paymentAnsweredAt?: Date | null }): Date {
  const answered = report.paymentAnsweredAt ?? null;
  if (report.payment === "nao" && answered && answered > revealed) return answered;
  return revealed;
}

export function canContest(input: {
  report: { side: ReportSide; attendance: Attendance | null; payment: Payment | null; subjectUserId: string };
  userId: string; revealed: Date; now: Date; alreadyContested: boolean;
}) {
  return input.report.subjectUserId === input.userId && !input.alreadyContested && isContestableOutcome(input.report)
    && input.now >= input.revealed && input.now < contestDeadline(input.revealed);
}

/** R5: quem cancela a menos de 12 h do início registra "Avisou que não iria". */
export function isLateCancellation(shift: ScheduledShift, cancelledAt: Date) {
  const start = getWorkStart(shift);
  if (!start) return false;
  const lead = start.getTime() - cancelledAt.getTime();
  return lead >= 0 && lead < LATE_CANCEL_MS;
}

/** Resultado de 0 a 1 de um relato sobre o profissional; null quando nenhum campo se aplica. */
export function workerOutcome(report: { attendance: Attendance | null; punctuality: Punctuality | null; asAgreed: AsAgreed | null }) {
  const parts: [number, number][] = [];
  if (report.attendance) parts.push([0.6, report.attendance === "compareceu" ? 1 : report.attendance === "avisou" ? 0.5 : 0]);
  if (report.attendance === "compareceu" && report.punctuality) parts.push([0.2, report.punctuality === "sim" ? 1 : report.punctuality === "atrasou_pouco" ? 0.5 : 0]);
  if (report.attendance === "compareceu" && report.asAgreed) parts.push([0.2, report.asAgreed === "sim" ? 1 : report.asAgreed === "em_parte" ? 0.5 : 0]);
  return weighted(parts);
}

/** Resultado de 0 a 1 de um relato sobre o contratante; pagamento a vencer sai do denominador. */
export function hirerOutcome(report: { payment: Payment | null; functionAsAnnounced: YesNo | null; conditionsRespected: YesNo | null }) {
  const parts: [number, number][] = [];
  if (report.payment === "sim" || report.payment === "nao") parts.push([0.5, report.payment === "sim" ? 1 : 0]);
  if (report.functionAsAnnounced) parts.push([0.25, report.functionAsAnnounced === "sim" ? 1 : 0]);
  if (report.conditionsRespected) parts.push([0.25, report.conditionsRespected === "sim" ? 1 : 0]);
  return weighted(parts);
}

function weighted(parts: [number, number][]) {
  const total = parts.reduce((sum, [weight]) => sum + weight, 0);
  if (!total) return null;
  return parts.reduce((sum, [weight, value]) => sum + weight * value, 0) / total;
}

/** Peso do avaliador: 0,5 com até 2 contrapartes anteriores distintas, 1 a partir de 3. */
export function raterWeight(priorDistinctCounterparts: number) {
  return priorDistinctCounterparts >= 3 ? 1 : 0.5;
}

/** Evidência já elegível para cálculo (revelada e fora de contestação aberta ou removida). */
export type TrustEvidence = {
  authorUserId: string;
  /** Momento do relato (ou do cancelamento), para escolher os mais recentes do par. */
  at: Date;
  outcome: number | null;
  raterWeight: number;
  functionSlug?: string;
};

/** Nota D4: (3 × 0,75 + Σ peso × resultado) / (3 + Σ pesos), com até 3 relatos recentes por par. */
export function d4Score(evidence: readonly TrustEvidence[], functionSlug?: string) {
  const scoped = evidence.filter((item) => item.outcome !== null && (!functionSlug || item.functionSlug === functionSlug));
  const byPair = new Map<string, TrustEvidence[]>();
  for (const item of scoped) byPair.set(item.authorUserId, [...(byPair.get(item.authorUserId) ?? []), item]);
  let weights = 0;
  let sum = 0;
  for (const items of byPair.values()) {
    for (const item of [...items].sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, PAIR_CAP)) {
      weights += item.raterWeight;
      sum += item.raterWeight * (item.outcome ?? 0);
    }
  }
  return (3 * 0.75 + sum) / (3 + weights);
}

export function distinctCounterparts(evidence: readonly { authorUserId: string; outcome: number | null }[]) {
  return new Set(evidence.filter((item) => item.outcome !== null).map((item) => item.authorUserId)).size;
}

/** R6: na ordenação, quem ainda não tem 3 contrapartes concorre pela base neutra (0,75). */
export function rankingScore(evidence: readonly TrustEvidence[], functionSlug?: string) {
  const scoped = functionSlug ? evidence.filter((item) => item.functionSlug === functionSlug) : evidence;
  if (distinctCounterparts(scoped) < RANKING_MIN_COUNTERPARTS) return { score: 0.75, ranked: false };
  return { score: d4Score(scoped), ranked: true };
}

export type WorkerCounts = { confirmed: number; present: number; notices: number; absences: number };
export type HirerCounts = { hires: number; paidAsAgreed: number; paymentRated: number };

export function workerCountsLabel(counts: WorkerCounts) {
  if (!counts.confirmed && !counts.present && !counts.notices && !counts.absences) return "Sem histórico";
  return `${counts.confirmed} ${counts.confirmed === 1 ? "turno confirmado" : "turnos confirmados"} · ${counts.present} ${counts.present === 1 ? "presença" : "presenças"} · ${counts.notices} ${counts.notices === 1 ? "aviso" : "avisos"} · ${counts.absences} ${counts.absences === 1 ? "falta" : "faltas"}`;
}

export function hirerCountsLabel(counts: HirerCounts) {
  if (!counts.hires && !counts.paymentRated) return "Sem histórico";
  return `${counts.hires} ${counts.hires === 1 ? "contratação" : "contratações"} · ${counts.paidAsAgreed} ${counts.paidAsAgreed === 1 ? "pagamento" : "pagamentos"} como combinado de ${counts.paymentRated} ${counts.paymentRated === 1 ? "avaliado" : "avaliados"}`;
}

/** Estado do relato para a lista de compromissos, do ponto de vista de quem vê. */
export type ReportStatusView = "aguardando_turno" | "pendente" | "enviado_aguardando" | "revelado" | "em_contestacao" | "encerrado_sem_relato";

export function reportStatusView(input: {
  phase: ReportPhase; mineSubmitted: boolean; revealed: boolean; contestOpen: boolean;
}): ReportStatusView | null {
  if (input.phase === "nao_elegivel") return null;
  if (input.contestOpen) return "em_contestacao";
  if (input.revealed && (input.mineSubmitted || input.phase === "encerrado")) return input.mineSubmitted ? "revelado" : "encerrado_sem_relato";
  if (input.phase === "aguardando") return "aguardando_turno";
  if (input.mineSubmitted) return "enviado_aguardando";
  if (input.phase === "encerrado") return "encerrado_sem_relato";
  return "pendente";
}

export const reportStatusLabel: Record<ReportStatusView, string> = {
  aguardando_turno: "Relato abre depois do turno",
  pendente: "Relato pendente",
  enviado_aguardando: "Relato enviado · aguardando o outro lado",
  revelado: "Revelado",
  em_contestacao: "Em contestação",
  encerrado_sem_relato: "Prazo do relato encerrado",
};
