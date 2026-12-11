import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { and, eq, inArray, or } from "drizzle-orm";
import { connect } from "../src/db/client";
import {
  commitmentEvents,
  commitments,
  conversationEvents,
  conversations,
  functionCatalog,
  phoneShareConsents,
  privatePhoneContacts,
  participantBlocks,
  users,
  vacancies,
  vacancyInterests,
} from "../src/db/schema";
import { decryptPhone, PHONE_CONSENT_TEST_SENTINEL, PHONE_CONSENT_TEST_SENTINEL_UPDATED } from "../src/domain/phone-consent";
import { acceptCommitmentForWorker, selectCandidateForOwner } from "../src/server/commitments";
import { requestConversationForInterest, transitionConversation } from "../src/server/conversations";
import { createVacancyForUser, expressInterestForUser } from "../src/server/vacancies";

const TITLE = "QA local · consentimento telefônico contextual fictício";
const mode = process.argv[2];

function localDatePlus(days: number) {
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year ?? 2026, (month ?? 1) - 1, (day ?? 1) + days, 12)).toISOString().slice(0, 10);
}

async function cleanFixture(db: ReturnType<typeof connect>["db"], vacancyIds: string[]) {
  if (!vacancyIds.length) return;
  const interests = await db.select({ id: vacancyInterests.id }).from(vacancyInterests)
    .where(inArray(vacancyInterests.vacancyId, vacancyIds));
  const interestIds = interests.map((row) => row.id);
  const conversationRows = interestIds.length
    ? await db.select({ id: conversations.id }).from(conversations).where(inArray(conversations.interestId, interestIds))
    : [];
  const conversationIds = conversationRows.map((row) => row.id);
  const commitmentRows = interestIds.length
    ? await db.select({ id: commitments.id }).from(commitments).where(inArray(commitments.interestId, interestIds))
    : [];
  const commitmentIds = commitmentRows.map((row) => row.id);
  await db.transaction(async (tx) => {
    if (conversationIds.length) await tx.delete(phoneShareConsents).where(inArray(phoneShareConsents.conversationId, conversationIds));
    if (commitmentIds.length) await tx.delete(phoneShareConsents).where(inArray(phoneShareConsents.commitmentId, commitmentIds));
    if (conversationIds.length) await tx.delete(participantBlocks).where(and(
      inArray(participantBlocks.sourceConversationId, conversationIds),
      or(
        and(eq(participantBlocks.blockerUserId, "demo-contratante"), eq(participantBlocks.blockedUserId, "demo-trabalhador")),
        and(eq(participantBlocks.blockerUserId, "demo-trabalhador"), eq(participantBlocks.blockedUserId, "demo-contratante")),
      ),
    ));
    if (conversationIds.length) await tx.delete(conversationEvents).where(inArray(conversationEvents.conversationId, conversationIds));
    if (commitmentIds.length) await tx.delete(commitmentEvents).where(inArray(commitmentEvents.commitmentId, commitmentIds));
    if (conversationIds.length) await tx.delete(conversations).where(inArray(conversations.id, conversationIds));
    if (commitmentIds.length) await tx.delete(commitments).where(inArray(commitments.id, commitmentIds));
    if (interestIds.length) await tx.delete(vacancyInterests).where(inArray(vacancyInterests.id, interestIds));
    await tx.delete(vacancies).where(inArray(vacancies.id, vacancyIds));
  });

  // Remove only impossible local sentinels and only after this fixture left no consent history for that owner.
  for (const ownerUserId of ["demo-contratante", "demo-trabalhador"]) {
    const [contact] = await db.select({ encryptedPhone: privatePhoneContacts.encryptedPhone })
      .from(privatePhoneContacts).where(eq(privatePhoneContacts.userId, ownerUserId)).limit(1);
    if (!contact) continue;
    let normalized: string;
    try { normalized = decryptPhone(contact.encryptedPhone); } catch { continue; }
    if (normalized !== `+55${PHONE_CONSENT_TEST_SENTINEL}` && normalized !== `+55${PHONE_CONSENT_TEST_SENTINEL_UPDATED}`) continue;
    const [remainingConsent] = await db.select({ id: phoneShareConsents.id }).from(phoneShareConsents)
      .where(eq(phoneShareConsents.ownerUserId, ownerUserId)).limit(1);
    if (!remainingConsent) await db.delete(privatePhoneContacts).where(eq(privatePhoneContacts.userId, ownerUserId));
  }
}

async function main() {
  if (process.env.DATABASE_URL) throw new Error("Execute sem DATABASE_URL herdada; a fixture lê somente .env.local.");
  if (existsSync(".env.local")) loadEnvFile(".env.local");
  const url = new URL(process.env.DATABASE_URL ?? "");
  if (url.protocol !== "postgres:" || url.hostname !== "127.0.0.1" || url.pathname !== "/novomec_demo") {
    throw new Error("Fixture restrita ao banco fictício local novomec_demo.");
  }
  if (process.env.DEMO_MODE !== "true" || process.env.PHONE_CONSENT_TEST_MODE !== "true" || !process.env.CONTACT_PHONE_ENCRYPTION_KEY) {
    throw new Error("Ative somente no .env.local o modo demo, o modo de telefone fictício e a chave local de cifragem.");
  }
  Reflect.set(process.env, "NODE_ENV", "development");
  const { db, sql } = connect(url.href);
  try {
    const [owner] = await db.select({ demo: users.demo, hirer: users.hirer }).from(users)
      .where(eq(users.id, "demo-contratante")).limit(1);
    const [worker] = await db.select({ demo: users.demo, worker: users.worker }).from(users)
      .where(eq(users.id, "demo-trabalhador")).limit(1);
    assert.ok(owner?.demo && owner.hirer && worker?.demo && worker.worker, "as contas de demonstração esperadas precisam estar ativas");

    // Never overwrite an existing non-fixture contact on demo accounts.
    for (const userId of ["demo-contratante", "demo-trabalhador"]) {
      const [contact] = await db.select({ encryptedPhone: privatePhoneContacts.encryptedPhone })
        .from(privatePhoneContacts).where(eq(privatePhoneContacts.userId, userId)).limit(1);
      if (!contact) continue;
      const normalized = decryptPhone(contact.encryptedPhone);
      assert.ok(
        normalized === `+55${PHONE_CONSENT_TEST_SENTINEL}` || normalized === `+55${PHONE_CONSENT_TEST_SENTINEL_UPDATED}`,
        "a fixture não altera um telefone já cadastrado que não seja um sentinela fictício local",
      );
    }

    const oldVacancyIds = (await db.select({ id: vacancies.id }).from(vacancies)
      .where(and(eq(vacancies.ownerUserId, "demo-contratante"), eq(vacancies.title, TITLE))))
      .map((row) => row.id);
    if (oldVacancyIds.length) await cleanFixture(db, oldVacancyIds);
    if (mode === "clean") {
      console.log("A fixture fictícia de consentimento telefônico foi removida; contas e outras publicações foram preservadas.");
      return;
    }
    if (mode !== "seed") throw new Error("Use npm run fixture:contact-phone -- seed ou clean.");

    const [garcom] = await db.select({ slug: functionCatalog.slug }).from(functionCatalog)
      .where(eq(functionCatalog.slug, "garcom")).limit(1);
    assert.ok(garcom, "execute npm run db:seed antes de preparar a fixture");
    const date = localDatePlus(7);
    const vacancy = await createVacancyForUser("demo-contratante", {
      title: TITLE,
      type: "diaria",
      functionSlug: garcom.slug,
      description: "Vaga sintética local para revisar autorização contextual e revogável de telefone.",
      workDate: date,
      startsAt: "18:00",
      endsAt: "23:00",
      endsNextDay: false,
      amount: "180,00",
      closesOn: localDatePlus(6),
      publishWorkplaceAddress: false,
    });
    if (!vacancy.ok) throw new Error(Object.values(vacancy.errors).join(" ") || "Não foi possível criar a vaga fictícia.");
    const interest = await expressInterestForUser("demo-trabalhador", vacancy.id);
    if (!interest.ok) {
      await cleanFixture(db, [vacancy.id]);
      throw new Error("A conta demo do profissional precisa ter Garçom ativo para esta fixture.");
    }
    const [interestRow] = await db.select({ id: vacancyInterests.id }).from(vacancyInterests)
      .where(and(eq(vacancyInterests.vacancyId, vacancy.id), eq(vacancyInterests.workerUserId, "demo-trabalhador"))).limit(1);
    assert.ok(interestRow);

    const request = await requestConversationForInterest("demo-contratante", interestRow.id);
    assert.ok(request.ok, "a conta demo pode solicitar uma conversa para a candidatura");
    if (!request.ok) throw new Error("Falha ao criar a conversa fictícia.");
    const acceptedConversation = await transitionConversation("demo-trabalhador", request.conversationId, "aceitar");
    assert.ok(acceptedConversation.ok, "a contraparte aceita a conversa explicitamente");

    const selection = await selectCandidateForOwner("demo-contratante", vacancy.id, interestRow.id);
    assert.ok(selection.ok, "contratante seleciona a candidatura fictícia");
    if (!selection.ok) throw new Error("Falha ao criar a proposta fictícia.");
    const acceptedCommitment = await acceptCommitmentForWorker("demo-trabalhador", selection.commitmentId);
    assert.ok(acceptedCommitment.ok, "o profissional confirma o compromisso fictício");

    console.log(`Fixture fictícia criada: vaga Garçom, ${date}, 18h–23h, R$ 180,00.`);
    console.log(`Conversa aceita: ${request.conversationId} — /conversas/${request.conversationId}`);
    console.log(`Compromisso confirmado: ${selection.commitmentId} — /compromissos`);
    console.log("Use sessões de demonstração separadas: /dev/demo como contratante e como trabalhador. Cada titular pode testar com o sentinela fictício 00000000000 (DDD 00, nunca roteável); nenhum telefone é previamente concedido.");
    console.log("A vaga não publica endereço preciso. Para limpar somente esta fixture: npm run fixture:contact-phone -- clean.");
  } finally {
    await sql.end();
  }
}

main().then(() => process.exit(0)).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Falha ao preparar a fixture fictícia de telefone.");
  process.exit(1);
});
