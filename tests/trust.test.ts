import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canAnswerPendingPayment, canContest, contestAnchor, contestDeadline, d4Score, getWorkEnd, hirerCountsLabel, hirerOutcome, isLateCancellation,
  isRevealed, raterWeight, rankingScore, reportPhase, reportStatusView, reportWindow, revealedAt, validateHirerReport,
  validateWorkerReport, workerCountsLabel, workerOutcome, type TrustEvidence,
} from "../src/domain/trust.ts";

const shift = { workDate: "2026-12-18", startsAt: "18:00", endsAt: "23:00", endsNextDay: false };
const overnight = { workDate: "2026-12-18", startsAt: "22:00", endsAt: "04:00", endsNextDay: true };

test("o fim do turno usa o horário congelado e cruza a meia-noite", () => {
  assert.equal(getWorkEnd(shift)?.toISOString(), "2026-12-19T02:00:00.000Z");
  assert.equal(getWorkEnd(overnight)?.toISOString(), "2026-12-19T07:00:00.000Z");
});

test("R3: relato abre 2 h após o término e fica 7 dias", () => {
  const window = reportWindow(shift)!;
  assert.equal(window.opensAt.toISOString(), "2026-12-19T04:00:00.000Z");
  assert.equal(window.closesAt.toISOString(), "2026-12-26T04:00:00.000Z");
  const confirmed = { ...shift, status: "confirmado" };
  assert.equal(reportPhase(confirmed, new Date("2026-12-19T03:59:59Z")), "aguardando");
  assert.equal(reportPhase(confirmed, new Date("2026-12-19T04:00:00Z")), "aberto");
  assert.equal(reportPhase(confirmed, new Date("2026-12-26T03:59:59Z")), "aberto");
  assert.equal(reportPhase(confirmed, new Date("2026-12-26T04:00:00Z")), "encerrado");
});

test("compromisso cancelado ou aguardando aceite não gera relato", () => {
  const now = new Date("2026-12-20T00:00:00Z");
  assert.equal(reportPhase({ ...shift, status: "cancelado_antes_inicio" }, now), "nao_elegivel");
  assert.equal(reportPhase({ ...shift, status: "aguardando_aceite" }, now), "nao_elegivel");
});

test("relato do contratante: pontualidade e combinado só quando compareceu", () => {
  assert.equal(validateHirerReport({}).ok, false);
  const missing = validateHirerReport({ attendance: "compareceu" });
  assert.equal(missing.ok, false);
  if (!missing.ok) assert.deepEqual(Object.keys(missing.errors).sort(), ["asAgreed", "punctuality"]);
  const absent = validateHirerReport({ attendance: "faltou", punctuality: "sim", asAgreed: "sim" });
  assert.deepEqual(absent, { ok: true, value: { attendance: "faltou", punctuality: null, asAgreed: null, privateComment: null } });
  assert.equal(validateHirerReport({ attendance: "talvez" }).ok, false);
  assert.equal(validateHirerReport({ attendance: "avisou", privateComment: "x".repeat(501) }).ok, false);
});

test("relato do profissional: 'ainda não venceu' exige data futura", () => {
  const base = { functionAsAnnounced: "sim", conditionsRespected: "nao" };
  assert.equal(validateWorkerReport({ ...base, payment: "ainda_nao_venceu" }, "2026-12-20").ok, false);
  assert.equal(validateWorkerReport({ ...base, payment: "ainda_nao_venceu", paymentDueDate: "2026-12-20" }, "2026-12-20").ok, false);
  const ok = validateWorkerReport({ ...base, payment: "ainda_nao_venceu", paymentDueDate: "2026-12-30" }, "2026-12-20");
  assert.equal(ok.ok && ok.value.paymentDueDate, "2026-12-30");
  const paid = validateWorkerReport({ ...base, payment: "sim", paymentDueDate: "2026-12-30" }, "2026-12-20");
  assert.equal(paid.ok && paid.value.paymentDueDate, null);
  assert.equal(canAnswerPendingPayment({ payment: "ainda_nao_venceu", paymentDueDate: "2026-12-30" }, "2026-12-29"), false);
  assert.equal(canAnswerPendingPayment({ payment: "ainda_nao_venceu", paymentDueDate: "2026-12-30" }, "2026-12-30"), true);
  assert.equal(canAnswerPendingPayment({ payment: "sim", paymentDueDate: null }, "2026-12-30"), false);
});

test("relato cego: revela no segundo envio ou quando a janela fecha", () => {
  const closesAt = new Date("2026-12-26T04:00:00Z");
  const first = new Date("2026-12-19T10:00:00Z");
  const second = new Date("2026-12-20T10:00:00Z");
  assert.equal(revealedAt({ hirerSubmittedAt: first, workerSubmittedAt: second, closesAt }).toISOString(), second.toISOString());
  assert.equal(revealedAt({ hirerSubmittedAt: second, workerSubmittedAt: first, closesAt }).toISOString(), second.toISOString());
  assert.equal(revealedAt({ hirerSubmittedAt: first, workerSubmittedAt: null, closesAt }).toISOString(), closesAt.toISOString());
  assert.equal(isRevealed({ hirerSubmittedAt: first, workerSubmittedAt: null, closesAt }, new Date("2026-12-25T00:00:00Z")), false);
  assert.equal(isRevealed({ hirerSubmittedAt: first, workerSubmittedAt: null, closesAt }, closesAt), true);
});

test("R4: só quem recebeu falta ou não pagamento contesta, em até 7 dias após revelar", () => {
  const revealed = new Date("2026-12-20T10:00:00Z");
  const absence = { side: "contratante" as const, attendance: "faltou" as const, payment: null, subjectUserId: "w" };
  assert.equal(canContest({ report: absence, userId: "w", revealed, now: new Date("2026-12-21T00:00:00Z"), alreadyContested: false }), true);
  assert.equal(canContest({ report: absence, userId: "h", revealed, now: new Date("2026-12-21T00:00:00Z"), alreadyContested: false }), false);
  assert.equal(canContest({ report: absence, userId: "w", revealed, now: contestDeadline(revealed), alreadyContested: false }), false);
  assert.equal(canContest({ report: absence, userId: "w", revealed, now: new Date("2026-12-21T00:00:00Z"), alreadyContested: true }), false);
  assert.equal(canContest({ report: { ...absence, attendance: "avisou" }, userId: "w", revealed, now: new Date("2026-12-21T00:00:00Z"), alreadyContested: false }), false);
  const unpaid = { side: "trabalhador" as const, attendance: null, payment: "nao" as const, subjectUserId: "h" };
  assert.equal(canContest({ report: unpaid, userId: "h", revealed, now: new Date("2026-12-21T00:00:00Z"), alreadyContested: false }), true);
});

test("R5: cancelamento com 11h59 conta, com 12h00 não", () => {
  // Início 18/12 18:00 em São Paulo = 21:00 UTC.
  assert.equal(isLateCancellation(shift, new Date("2026-12-18T09:01:00Z")), true);
  assert.equal(isLateCancellation(shift, new Date("2026-12-18T09:00:00Z")), false);
  assert.equal(isLateCancellation(shift, new Date("2026-12-18T21:00:01Z")), false);
});

test("resultados por relato seguem os pesos do D4", () => {
  assert.equal(workerOutcome({ attendance: "compareceu", punctuality: "sim", asAgreed: "sim" }), 1);
  assert.ok(Math.abs((workerOutcome({ attendance: "compareceu", punctuality: "atrasou_pouco", asAgreed: "em_parte" }) ?? 0) - 0.8) < 1e-9);
  assert.equal(workerOutcome({ attendance: "avisou", punctuality: null, asAgreed: null }), 0.5);
  assert.equal(workerOutcome({ attendance: "faltou", punctuality: null, asAgreed: null }), 0);
  assert.equal(hirerOutcome({ payment: "sim", functionAsAnnounced: "sim", conditionsRespected: "nao" }), 0.75);
  assert.equal(hirerOutcome({ payment: "ainda_nao_venceu", functionAsAnnounced: "sim", conditionsRespected: "sim" }), 1);
  assert.equal(hirerOutcome({ payment: null, functionAsAnnounced: null, conditionsRespected: null }), null);
});

test("nota D4 parte da base neutra, pesa o avaliador e limita 3 relatos por par", () => {
  assert.equal(d4Score([]), 0.75);
  assert.equal(raterWeight(2), 0.5);
  assert.equal(raterWeight(3), 1);
  const at = (day: number) => new Date(Date.UTC(2026, 11, day));
  const one: TrustEvidence = { authorUserId: "a", at: at(1), outcome: 1, raterWeight: 1 };
  assert.equal(d4Score([one]), (2.25 + 1) / 4);
  const repeated = [1, 2, 3, 4].map((day) => ({ authorUserId: "a", at: at(day), outcome: day === 1 ? 0 : 1, raterWeight: 1 }));
  // O relato mais antigo (resultado 0) fica de fora pelo limite por par.
  assert.equal(d4Score(repeated), (2.25 + 3) / 6);
  // Determinístico: a ordem de entrada não muda o resultado.
  assert.equal(d4Score([...repeated].reverse()), d4Score(repeated));
});

test("R6: ordenação usa a nota só com 3 contrapartes diferentes", () => {
  const at = new Date("2026-12-01T00:00:00Z");
  const two = ["a", "b"].map((author) => ({ authorUserId: author, at, outcome: 1, raterWeight: 1 }));
  assert.deepEqual(rankingScore(two), { score: 0.75, ranked: false });
  const sameAuthor = ["a", "a", "a"].map((author, index) => ({ authorUserId: author, at: new Date(at.getTime() + index), outcome: 1, raterWeight: 1 }));
  assert.equal(rankingScore(sameAuthor).ranked, false);
  const three = ["a", "b", "c"].map((author) => ({ authorUserId: author, at, outcome: 1, raterWeight: 1 }));
  assert.deepEqual(rankingScore(three), { score: (2.25 + 3) / 6, ranked: true });
  const byFunction = three.map((item, index) => ({ ...item, functionSlug: index ? "garcom" : "barman" }));
  assert.equal(rankingScore(byFunction, "garcom").ranked, false);
});

test("contagens em vez de estrelas", () => {
  assert.equal(workerCountsLabel({ confirmed: 0, present: 0, notices: 0, absences: 0 }), "Sem histórico");
  assert.equal(workerCountsLabel({ confirmed: 18, present: 17, notices: 1, absences: 0 }), "18 turnos confirmados · 17 presenças · 1 aviso · 0 faltas");
  assert.equal(hirerCountsLabel({ hires: 12, paidAsAgreed: 10, paymentRated: 11 }), "12 contratações · 10 pagamentos como combinado de 11 avaliados");
  assert.equal(hirerCountsLabel({ hires: 0, paidAsAgreed: 0, paymentRated: 0 }), "Sem histórico");
});

test("estado do relato na lista de compromissos", () => {
  assert.equal(reportStatusView({ phase: "nao_elegivel", mineSubmitted: false, revealed: false, contestOpen: false }), null);
  assert.equal(reportStatusView({ phase: "aguardando", mineSubmitted: false, revealed: false, contestOpen: false }), "aguardando_turno");
  assert.equal(reportStatusView({ phase: "aberto", mineSubmitted: false, revealed: false, contestOpen: false }), "pendente");
  assert.equal(reportStatusView({ phase: "aberto", mineSubmitted: true, revealed: false, contestOpen: false }), "enviado_aguardando");
  assert.equal(reportStatusView({ phase: "aberto", mineSubmitted: true, revealed: true, contestOpen: false }), "revelado");
  assert.equal(reportStatusView({ phase: "encerrado", mineSubmitted: false, revealed: true, contestOpen: false }), "encerrado_sem_relato");
  assert.equal(reportStatusView({ phase: "encerrado", mineSubmitted: true, revealed: true, contestOpen: true }), "em_contestacao");
});

test("Início: relato pendente vem logo depois da ação com prazo", async () => {
  const { decideNextAction } = await import("../src/domain/next-action.ts");
  const base = { mode: "trabalhar" as const, awaitingMyAcceptance: 0, awaitingWorkerAcceptance: 0, activeInterests: 2, interestsToReview: 0, publishedVacancies: 0 };
  assert.equal(decideNextAction({ ...base, awaitingMyAcceptance: 1, pendingReports: 1 }).kind, "worker-selected");
  const report = decideNextAction({ ...base, pendingReports: 1, reportHref: "/compromissos/abc/relato" });
  assert.equal(report.kind, "report-pending");
  assert.equal(report.primary.href, "/compromissos/abc/relato");
  assert.match(decideNextAction({ ...base, pendingReports: 2 }).title, /2 turnos/);
  const hirer = { ...base, mode: "contratar" as const, activeInterests: 0 };
  assert.equal(decideNextAction({ ...hirer, interestsToReview: 1, pendingReports: 1 }).kind, "hirer-review");
  assert.equal(decideNextAction({ ...hirer, awaitingWorkerAcceptance: 1, pendingReports: 1 }).kind, "report-pending");
});

test("migração 0019 é aditiva: só cria tabelas, chaves e índices novos", async () => {
  const { readFileSync } = await import("node:fs");
  const sql = readFileSync(new URL("../drizzle/0019_shift_reports.sql", import.meta.url), "utf8");
  const statements = sql.split("--> statement-breakpoint").map((part) => part.trim()).filter(Boolean);
  assert.ok(statements.length > 0);
  for (const statement of statements) {
    assert.match(statement, /^(CREATE TABLE "shift_report(s|_contests)"|ALTER TABLE "shift_report(s|_contests)" ADD CONSTRAINT|CREATE INDEX "shift_report)/, statement.slice(0, 80));
  }
  assert.doesNotMatch(sql.replace(/ON (DELETE|UPDATE) (restrict|no action|cascade)/gi, ""), /\b(DROP|RENAME|ALTER COLUMN|DELETE|UPDATE|TRUNCATE)\b/i);
  assert.match(sql, /UNIQUE\("commitment_id","author_user_id"\)/);
  assert.match(sql, /shift_report_contests_report_unique" UNIQUE\("report_id"\)/);
});

test("R4: \"Não pagou\" respondido depois da revelação reabre a janela de contestação a partir da resposta", () => {
  const revealed = new Date("2026-12-20T10:00:00Z");
  const answeredAt = new Date("2027-01-10T12:00:00Z");
  const unpaid = { side: "trabalhador" as const, attendance: null, payment: "nao" as const, subjectUserId: "h", paymentAnsweredAt: answeredAt };
  const anchor = contestAnchor(revealed, unpaid);
  assert.equal(anchor.toISOString(), answeredAt.toISOString());
  assert.equal(canContest({ report: unpaid, userId: "h", revealed: anchor, now: new Date("2027-01-12T00:00:00Z"), alreadyContested: false }), true);
  assert.equal(canContest({ report: unpaid, userId: "h", revealed: anchor, now: contestDeadline(answeredAt), alreadyContested: false }), false);
  assert.equal(contestAnchor(revealed, { payment: "sim", paymentAnsweredAt: answeredAt }).toISOString(), revealed.toISOString());
  assert.equal(contestAnchor(revealed, { payment: "nao", paymentAnsweredAt: null }).toISOString(), revealed.toISOString());
});
