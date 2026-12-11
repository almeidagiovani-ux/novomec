import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { and, eq, inArray } from "drizzle-orm";
import { connect } from "../src/db/client";
import { commitmentEvents, commitments, conversationEvents, conversations, functionCatalog, users, vacancies, vacancyInterests } from "../src/db/schema";
import { createVacancyForUser, expressInterestForUser } from "../src/server/vacancies";
import { requestConversationForInterest, transitionConversation } from "../src/server/conversations";

const TITLE = "QA local · mensagens de conversa fictícia";
const mode = process.argv[2];

function localDatePlus(days: number) {
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year ?? 2026, (month ?? 1) - 1, (day ?? 1) + days, 12)).toISOString().slice(0, 10);
}

async function main() {
  if (process.env.DATABASE_URL) throw new Error("Execute sem DATABASE_URL herdada; o script usa apenas .env.local.");
  if (existsSync(".env.local")) loadEnvFile(".env.local");
  const url = new URL(process.env.DATABASE_URL ?? "");
  if (url.protocol !== "postgres:" || url.hostname !== "127.0.0.1" || url.pathname !== "/novomec_demo") {
    throw new Error("Fixture restrita ao banco fictício local novomec_demo.");
  }
  if (process.env.DEMO_MODE !== "true") throw new Error("Ative DEMO_MODE somente na configuração local antes de preparar a fixture.");
  Reflect.set(process.env, "NODE_ENV", "development");
  const { db, sql } = connect(url.href);
  try {
    const [owner] = await db.select({ demo: users.demo, hirer: users.hirer }).from(users).where(eq(users.id, "demo-contratante")).limit(1);
    const [worker] = await db.select({ demo: users.demo, worker: users.worker }).from(users).where(eq(users.id, "demo-trabalhador")).limit(1);
    assert.ok(owner?.demo && owner.hirer && worker?.demo && worker.worker, "as duas contas demo seed precisam existir e manter seus modos");

    const staleIds = (await db.select({ id: vacancies.id }).from(vacancies)
      .where(and(eq(vacancies.ownerUserId, "demo-contratante"), eq(vacancies.title, TITLE)))).map((item) => item.id);
    if (staleIds.length) await cleanFixture(db, staleIds);
    if (mode === "clean") {
      console.log("Fixture fictícia de conversa removida; nenhuma outra publicação ou conta foi alterada.");
      return;
    }
    if (mode !== "seed") throw new Error("Use o comando seed ou clean.");

    const [garcom] = await db.select({ slug: functionCatalog.slug }).from(functionCatalog)
      .where(eq(functionCatalog.slug, "garcom")).limit(1);
    assert.ok(garcom, "execute npm run db:seed antes de preparar a fixture");
    const workDate = localDatePlus(5);
    const created = await createVacancyForUser("demo-contratante", {
      title: TITLE,
      type: "diaria",
      functionSlug: garcom.slug,
      description: "Vaga fictícia local para revisar solicitação e aceite independente de conversa.",
      workDate,
      startsAt: "18:00",
      endsAt: "23:00",
      endsNextDay: false,
      amount: "180,00",
      closesOn: localDatePlus(4),
      publishWorkplaceAddress: false,
    });
    if (!created.ok) throw new Error(Object.values(created.errors).join(" ") || "Não foi possível criar a vaga fictícia.");
    const interest = await expressInterestForUser("demo-trabalhador", created.id);
    if (!interest.ok) {
      await cleanFixture(db, [created.id]);
      throw new Error("A conta demo do profissional precisa de Garçom ativo para esta fixture.");
    }
    const [interestRow] = await db.select({ id: vacancyInterests.id }).from(vacancyInterests)
      .where(and(eq(vacancyInterests.vacancyId, created.id), eq(vacancyInterests.workerUserId, "demo-trabalhador"))).limit(1);
    assert.ok(interestRow);
    const request = await requestConversationForInterest("demo-contratante", interestRow.id);
    assert.equal(request.ok, true, "a fixture cria a conversa pelo fluxo de domínio");
    if (!request.ok) throw new Error("Não foi possível solicitar a conversa fictícia.");
    const accepted = await transitionConversation("demo-trabalhador", request.conversationId, "aceitar");
    assert.equal(accepted.ok, true, "a conta demo do trabalhador aceita explicitamente a conversa");
    if (!accepted.ok) throw new Error("Não foi possível aceitar a conversa fictícia.");
    console.log(`Fixture: ${TITLE}; candidatura ${interestRow.id}; diária de Garçom em Centro · Limeira, ${workDate}, 18h–23h, R$ 180,00.`);
    console.log(`Conversa aceita fictícia: ${request.conversationId}; abra /conversas/${request.conversationId} nas duas contas.`);
    console.log("Contratante: entre em /dev/demo como contratante. Trabalhador: use uma sessão fictícia separada em /dev/demo como trabalhador.");
    console.log("A conversa fica aceita para testar texto simples, histórico, paginação e bloqueio. Nenhum endereço preciso foi configurado.");
    console.log("Para remover somente esta fixture, rode npm run fixture:conversations -- clean.");
  } finally {
    await sql.end();
  }
}

async function cleanFixture(db: ReturnType<typeof connect>["db"], vacancyIds: string[]) {
  if (!vacancyIds.length) return;
  const interestRows = await db.select({ id: vacancyInterests.id }).from(vacancyInterests).where(inArray(vacancyInterests.vacancyId, vacancyIds));
  const interestIds = interestRows.map((row) => row.id);
  const conversationRows = interestIds.length
    ? await db.select({ id: conversations.id }).from(conversations).where(inArray(conversations.interestId, interestIds))
    : [];
  const conversationIds = conversationRows.map((row) => row.id);
  const commitmentRows = interestIds.length
    ? await db.select({ id: commitments.id }).from(commitments).where(inArray(commitments.interestId, interestIds))
    : [];
  const commitmentIds = commitmentRows.map((row) => row.id);
  await db.transaction(async (tx) => {
    if (conversationIds.length) await tx.delete(conversationEvents).where(inArray(conversationEvents.conversationId, conversationIds));
    if (conversationIds.length) await tx.delete(conversations).where(inArray(conversations.id, conversationIds));
    if (commitmentIds.length) await tx.delete(commitmentEvents).where(inArray(commitmentEvents.commitmentId, commitmentIds));
    if (commitmentIds.length) await tx.delete(commitments).where(inArray(commitments.id, commitmentIds));
    if (interestIds.length) await tx.delete(vacancyInterests).where(inArray(vacancyInterests.id, interestIds));
    await tx.delete(vacancies).where(inArray(vacancies.id, vacancyIds));
  });
}

main().then(() => process.exit(0)).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Falha ao preparar fixture fictícia.");
  process.exit(1);
});
