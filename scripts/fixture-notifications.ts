import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { and, eq, inArray, or } from "drizzle-orm";
import { connect } from "../src/db/client";
import {
  commitmentEvents,
  commitments,
  conversationEvents,
  conversationMessages,
  conversations,
  functionCatalog,
  participantBlocks,
  phoneShareConsents,
  users,
  vacancies,
  vacancyInterests,
} from "../src/db/schema";
import { acceptCommitmentForWorker, cancelCommitmentByParticipant, selectCandidateForOwner } from "../src/server/commitments";
import { requestConversationForInterest, sendConversationMessage, transitionConversation } from "../src/server/conversations";
import { createVacancyForUser, expressInterestForUser } from "../src/server/vacancies";

const TITLE = "QA local · avisos internos fictícios";
const command = process.argv[2];

function localDatePlus(days: number) {
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year ?? 2026, (month ?? 1) - 1, (day ?? 1) + days, 12)).toISOString().slice(0, 10);
}

async function cleanFixture(db: ReturnType<typeof connect>["db"], vacancyIds: string[]) {
  if (!vacancyIds.length) return;
  const interests = await db.select({ id: vacancyInterests.id }).from(vacancyInterests).where(inArray(vacancyInterests.vacancyId, vacancyIds));
  const interestIds = interests.map((item) => item.id);
  const conversationRows = interestIds.length ? await db.select({ id: conversations.id }).from(conversations)
    .where(inArray(conversations.interestId, interestIds)) : [];
  const conversationIds = conversationRows.map((item) => item.id);
  const commitmentRows = interestIds.length ? await db.select({ id: commitments.id }).from(commitments)
    .where(inArray(commitments.interestId, interestIds)) : [];
  const commitmentIds = commitmentRows.map((item) => item.id);

  await db.transaction(async (tx) => {
    if (conversationIds.length) {
      await tx.delete(phoneShareConsents).where(inArray(phoneShareConsents.conversationId, conversationIds));
      await tx.delete(participantBlocks).where(and(
        inArray(participantBlocks.sourceConversationId, conversationIds),
        or(
          and(eq(participantBlocks.blockerUserId, "demo-contratante"), eq(participantBlocks.blockedUserId, "demo-trabalhador")),
          and(eq(participantBlocks.blockerUserId, "demo-trabalhador"), eq(participantBlocks.blockedUserId, "demo-contratante")),
        ),
      ));
      await tx.delete(conversationMessages).where(inArray(conversationMessages.conversationId, conversationIds));
      await tx.delete(conversationEvents).where(inArray(conversationEvents.conversationId, conversationIds));
    }
    if (commitmentIds.length) {
      await tx.delete(phoneShareConsents).where(inArray(phoneShareConsents.commitmentId, commitmentIds));
      await tx.delete(commitmentEvents).where(inArray(commitmentEvents.commitmentId, commitmentIds));
      await tx.delete(commitments).where(inArray(commitments.id, commitmentIds));
    }
    if (conversationIds.length) await tx.delete(conversations).where(inArray(conversations.id, conversationIds));
    if (interestIds.length) await tx.delete(vacancyInterests).where(inArray(vacancyInterests.id, interestIds));
    await tx.delete(vacancies).where(inArray(vacancies.id, vacancyIds));
  });
}

async function main() {
  if (process.env.DATABASE_URL) throw new Error("Execute sem DATABASE_URL herdada; a rotina lê somente .env.local.");
  if (existsSync(".env.local")) loadEnvFile(".env.local");
  const url = new URL(process.env.DATABASE_URL ?? "");
  if (url.protocol !== "postgres:" || url.hostname !== "127.0.0.1" || url.pathname !== "/novomec_demo") {
    throw new Error("Fixture restrita ao PostgreSQL fictício local novomec_demo.");
  }
  if (process.env.DEMO_MODE !== "true") throw new Error("Ative DEMO_MODE somente em .env.local para usar as contas fictícias locais.");
  Reflect.set(process.env, "NODE_ENV", "development");
  const { db, sql } = connect(url.href);
  try {
    const [owner] = await db.select({ demo: users.demo, hirer: users.hirer }).from(users).where(eq(users.id, "demo-contratante")).limit(1);
    const [worker] = await db.select({ demo: users.demo, worker: users.worker }).from(users).where(eq(users.id, "demo-trabalhador")).limit(1);
    assert.ok(owner?.demo && owner.hirer && worker?.demo && worker.worker, "as duas contas demo esperadas devem permanecer ativas");
    const existing = await db.select({ id: vacancies.id }).from(vacancies)
      .where(and(eq(vacancies.ownerUserId, "demo-contratante"), eq(vacancies.title, TITLE)));
    if (command === "clean") {
      await cleanFixture(db, existing.map((item) => item.id));
      console.log("Somente a fixture de avisos internos foi removida; a fixture de telefone e as demais contas/publicações foram preservadas.");
      return;
    }
    if (command !== "seed") throw new Error("Use npm run fixture:notifications -- seed ou clean.");
    if (existing.length) throw new Error("A fixture de avisos já existe. Revise-a ou execute fixture:notifications -- clean antes de semear novamente.");

    const [garcom] = await db.select({ slug: functionCatalog.slug }).from(functionCatalog).where(eq(functionCatalog.slug, "garcom")).limit(1);
    assert.ok(garcom, "execute npm run db:seed antes de preparar a fixture");
    const date = localDatePlus(7);
    const vacancy = await createVacancyForUser("demo-contratante", {
      title: TITLE,
      type: "diaria",
      functionSlug: garcom.slug,
      description: "Vaga sintética de demonstração para conferir os avisos internos.",
      workDate: date,
      startsAt: "18:00",
      endsAt: "23:00",
      endsNextDay: false,
      amount: "180,00",
      closesOn: localDatePlus(6),
      publishWorkplaceAddress: false,
    });
    if (!vacancy.ok) throw new Error(Object.values(vacancy.errors).join(" ") || "Não foi possível criar a vaga fictícia.");
    const interestResult = await expressInterestForUser("demo-trabalhador", vacancy.id);
    if (!interestResult.ok) {
      await cleanFixture(db, [vacancy.id]);
      throw new Error("A conta demo do profissional precisa manter Garçom e disponibilidade ativos para a fixture.");
    }
    const [interest] = await db.select({ id: vacancyInterests.id }).from(vacancyInterests)
      .where(and(eq(vacancyInterests.vacancyId, vacancy.id), eq(vacancyInterests.workerUserId, "demo-trabalhador"))).limit(1);
    assert.ok(interest);
    const request = await requestConversationForInterest("demo-contratante", interest.id);
    if (!request.ok) throw new Error("Não foi possível criar a solicitação fictícia de conversa.");
    const acceptedConversation = await transitionConversation("demo-trabalhador", request.conversationId, "aceitar");
    assert.ok(acceptedConversation.ok, "contraparte aceita a conversa da fixture");
    for (const [senderId, body] of [
      ["demo-trabalhador", "Mensagem fictícia de demonstração."],
      ["demo-contratante", "Resposta fictícia de demonstração."],
    ] as const) {
      const sent = await sendConversationMessage(senderId, request.conversationId, body);
      assert.ok(sent.ok, "mensagem fictícia gera aviso genérico para a contraparte");
    }
    const selection = await selectCandidateForOwner("demo-contratante", vacancy.id, interest.id);
    if (!selection.ok) throw new Error("Não foi possível criar a proposta fictícia de compromisso.");
    const acceptance = await acceptCommitmentForWorker("demo-trabalhador", selection.commitmentId);
    assert.ok(acceptance.ok, "contraparte confirma o compromisso fictício");
    const cancellation = await cancelCommitmentByParticipant("demo-contratante", selection.commitmentId);
    assert.ok(cancellation.ok, "fixture encerra o compromisso antes do início para mostrar o aviso correspondente");

    console.log(`Fixture independente criada: ${vacancy.id} — diária fictícia de Garçom para ${date}, sem endereço preciso.`);
    console.log(`Conversa: ${request.conversationId} — /conversas/${request.conversationId}`);
    console.log(`Compromisso: ${selection.commitmentId} — /compromissos`);
    console.log("Use /dev/demo em duas sessões separadas como Rui/contratante e Lia/trabalhadora; abra /avisos em cada uma.");
    console.log("Há avisos fictícios de candidatura, pedido/aceite de conversa, mensagem genérica, proposta, confirmação e cancelamento. A rotina clean remove apenas esta vaga e os registros dependentes; não altera a fixture de telefone nem remove contatos declarados.");
  } finally {
    await sql.end();
  }
}

main().then(() => process.exit(0)).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Falha ao preparar fixture de avisos.");
  process.exit(1);
});
