import assert from "node:assert/strict";
import { test } from "node:test";
import { commitmentAcceptanceBlockReason, commitmentCancellationBlockReason, getWorkStart, selectionBlockReason, snapshotCommitmentTerms } from "../src/domain/commitment-rules.ts";

const now = new Date("2026-12-10T12:00:00.000Z");
const openVacancy = {
  status: "aberta" as const,
  closesAt: new Date("2026-12-12T20:00:00.000Z"),
  workDate: "2026-12-12",
  startsAt: "18:00:00",
  endsAt: "23:00:00",
  endsNextDay: false,
};

test("seleção exige vaga aberta, prazo vigente, início futuro e interesse ativo", () => {
  assert.equal(selectionBlockReason({ vacancy: openVacancy, interestStatus: "ativo", hirerUserId: "hirer", workerUserId: "worker", now }), null);
  assert.match(selectionBlockReason({ vacancy: { ...openVacancy, status: "cancelada" }, interestStatus: "ativo", hirerUserId: "hirer", workerUserId: "worker", now }) ?? "", /não está mais aberta/);
  assert.match(selectionBlockReason({ vacancy: { ...openVacancy, status: "fechada_com_alguem" }, interestStatus: "ativo", hirerUserId: "hirer", workerUserId: "worker", now }) ?? "", /não está mais aberta/);
  assert.match(selectionBlockReason({ vacancy: { ...openVacancy, closesAt: now }, interestStatus: "ativo", hirerUserId: "hirer", workerUserId: "worker", now }) ?? "", /prazo/);
  assert.match(selectionBlockReason({ vacancy: { ...openVacancy, workDate: "2026-12-10", startsAt: "08:00" }, interestStatus: "ativo", hirerUserId: "hirer", workerUserId: "worker", now }) ?? "", /futuro/);
  assert.match(selectionBlockReason({ vacancy: openVacancy, interestStatus: "retirado", hirerUserId: "hirer", workerUserId: "worker", now }) ?? "", /ativo/);
  assert.match(selectionBlockReason({ vacancy: openVacancy, interestStatus: "selecionado", hirerUserId: "hirer", workerUserId: "worker", now }) ?? "", /ativo/);
  assert.match(selectionBlockReason({ vacancy: openVacancy, interestStatus: "ativo", hirerUserId: "same", workerUserId: "same", now }) ?? "", /própria conta/);
});

test("data e hora de Limeira viram um instante coerente e horários inválidos são rejeitados", () => {
  assert.equal(getWorkStart({ workDate: "2026-12-12", startsAt: "18:00:00" })?.toISOString(), "2026-12-12T21:00:00.000Z");
  assert.equal(getWorkStart({ workDate: "2026-02-30", startsAt: "18:00" }), null);
  assert.equal(getWorkStart({ workDate: "2026-12-12", startsAt: "25:00" }), null);
});

test("só a pessoa selecionada pode aceitar uma proposta pendente antes do início", () => {
  const input = { status: "aguardando_aceite" as const, workerUserId: "worker", actorUserId: "worker", work: openVacancy, now };
  assert.equal(commitmentAcceptanceBlockReason(input), null);
  assert.match(commitmentAcceptanceBlockReason({ ...input, actorUserId: "hirer" }) ?? "", /pessoa selecionada/);
  assert.match(commitmentAcceptanceBlockReason({ ...input, status: "confirmado" }) ?? "", /aguardando aceite/);
  assert.match(commitmentAcceptanceBlockReason({ ...input, work: { workDate: "2026-12-10", startsAt: "08:00" } }) ?? "", /já passou/);
});

test("qualquer participante pode cancelar antes do início, uma única vez e sem registrar falta após o início", () => {
  const input = {
    status: "aguardando_aceite" as const,
    hirerUserId: "hirer",
    workerUserId: "worker",
    actorUserId: "hirer",
    work: openVacancy,
    now,
  };
  assert.equal(commitmentCancellationBlockReason(input), null);
  assert.equal(commitmentCancellationBlockReason({ ...input, actorUserId: "worker", status: "confirmado" }), null);
  assert.match(commitmentCancellationBlockReason({ ...input, actorUserId: "other" }) ?? "", /participantes/);
  assert.match(commitmentCancellationBlockReason({ ...input, status: "cancelado_antes_inicio" }) ?? "", /estado/);
  assert.match(commitmentCancellationBlockReason({ ...input, now: new Date("2026-12-12T21:00:00.000Z") }) ?? "", /já começou/);
  assert.match(commitmentCancellationBlockReason({ ...input, work: { workDate: "inválida", startsAt: "18:00" } }) ?? "", /verificar/);
});

test("termos congelados incluem período, local de trabalho, função e valor", () => {
  const terms = snapshotCommitmentTerms({
    ...openVacancy,
    type: "diaria",
    functionSlug: "garcom",
    functionName: "Garçom",
    establishmentName: "Bistrô Fictício",
    workerDisplayName: "Lia Fictícia",
    neighborhood: "Centro",
    city: "Limeira",
    workplaceAddress: null,
    amountCents: 18_000,
  });
  assert.deepEqual(terms, {
    establishmentName: "Bistrô Fictício",
    workerDisplayName: "Lia Fictícia",
    type: "diaria",
    functionSlug: "garcom",
    functionName: "Garçom",
    workDate: "2026-12-12",
    startsAt: "18:00:00",
    endsAt: "23:00:00",
    endsNextDay: false,
    workplaceLabel: "Centro · Limeira",
    amountCents: 18_000,
    termsVersion: 1,
  });
  assert.equal(snapshotCommitmentTerms({
    ...openVacancy,
    type: "fixa",
    functionSlug: "garcom",
    functionName: "Garçom",
    establishmentName: "Bistrô Fictício",
    workerDisplayName: "Lia Fictícia",
    neighborhood: "Centro",
    city: "Limeira",
    workplaceAddress: "Avenida Comercial Fictícia, 100 · autorização comercial",
    amountCents: 18_000,
  }).workplaceLabel, "Avenida Comercial Fictícia, 100 · autorização comercial");
});
