import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { and, eq, inArray } from "drizzle-orm";
import { connect } from "../src/db/client";
import {
  availabilityWindows,
  commitmentEvents,
  commitments,
  conversationEvents,
  conversations,
  establishments,
  functionCatalog,
  phoneShareConsents,
  privatePhoneContacts,
  profiles,
  sessions,
  users,
  vacancies,
  vacancyInterests,
  workerFunctions,
} from "../src/db/schema";
import { PHONE_CONSENT_TEST_SENTINEL, PHONE_CONSENT_TEST_SENTINEL_UPDATED, decryptPhone, normalizeBrazilianPhone } from "../src/domain/phone-consent";
import { cancelCommitmentByParticipant, acceptCommitmentForWorker, selectCandidateForOwner } from "../src/server/commitments";
import { blockConversationParticipant, requestConversationForInterest, transitionConversation } from "../src/server/conversations";
import { getPhoneConsentView, savePhoneConsent } from "../src/server/contact-phone";
import { createVacancyForUser, expressInterestForUser } from "../src/server/vacancies";

const TEST_TITLE = "Verificação de consentimento telefônico QA";

function localDatePlus(days: number) {
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year ?? 2026, (month ?? 1) - 1, (day ?? 1) + days, 12)).toISOString().slice(0, 10);
}

function visibleText(html: string) {
  return html.replace(/<!--[^]*?-->/g, " ").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
}

function decodeHtml(value: string) {
  return value.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}

function actionFormFromHtml(html: string, contextId: string) {
  const form = [...html.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/g)].map((match) => match[0])
    .find((candidate) => candidate.includes(`value="${contextId}"`) && candidate.includes('name="contextKind"'));
  assert.ok(form, `ação de telefone deve conter o contexto ${contextId}`);
  const data = new FormData();
  for (const match of form.matchAll(/<input[^>]*type="hidden"[^>]*>/g)) {
    const tag = match[0];
    const name = tag.match(/\bname="([^"]*)"/)?.[1];
    const value = tag.match(/\bvalue="([^"]*)"/)?.[1] ?? "";
    if (name) data.append(decodeHtml(name), decodeHtml(value));
  }
  assert.ok([...data.keys()].some((name) => name.startsWith("$ACTION_")), "formulário contém Server Action real");
  return data;
}

async function submitAction(url: string, data: FormData, cookie: string, origin: URL) {
  const response = await fetch(url, { method: "POST", headers: { cookie, origin: origin.origin, accept: "text/html" }, body: data, redirect: "manual" });
  await response.arrayBuffer();
  return response;
}

async function verify() {
  if (process.env.DATABASE_URL) throw new Error("Execute sem DATABASE_URL herdada; o script lê somente .env.local.");
  if (existsSync(".env.local")) loadEnvFile(".env.local");
  const databaseUrl = new URL(process.env.DATABASE_URL ?? "");
  if (databaseUrl.protocol !== "postgres:" || databaseUrl.hostname !== "127.0.0.1" || databaseUrl.pathname !== "/novomec_demo") {
    throw new Error("Verificação restrita ao PostgreSQL fictício local novomec_demo.");
  }
  if (!process.env.CONTACT_PHONE_ENCRYPTION_KEY || process.env.PHONE_CONSENT_TEST_MODE !== "true") {
    throw new Error("Configure chave local separada e PHONE_CONSENT_TEST_MODE para verificar somente telefones fictícios.");
  }
  Reflect.set(process.env, "NODE_ENV", "development");
  Reflect.set(process.env, "DEMO_MODE", "true");
  const origin = new URL(process.env.VERIFY_ORIGIN ?? "http://127.0.0.1:3000");
  if (origin.protocol !== "http:" || origin.hostname !== "127.0.0.1") throw new Error("A aplicação de verificação deve estar em loopback HTTP.");
  const url = (path: string) => new URL(path, origin).toString();

  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const hirerId = `verify-phone-hirer-${randomUUID()}`;
  const workerId = `verify-phone-worker-${randomUUID()}`;
  const outsiderId = `verify-phone-outsider-${randomUUID()}`;
  const userIds = [hirerId, workerId, outsiderId];
  const sessionTokens = userIds.map(() => randomBytes(32).toString("hex"));
  const { db, sql } = connect(databaseUrl.href);
  const createdVacancyIds: string[] = [];
  const createdInterestIds: string[] = [];
  const createdConversationIds: string[] = [];
  const createdCommitmentIds: string[] = [];
  const cookie = (index: number) => `authjs.session-token=${sessionTokens[index]}`;
  const hirerCookie = cookie(0);
  const workerCookie = cookie(1);

  try {
    const [garcom] = await db.select({ slug: functionCatalog.slug }).from(functionCatalog)
      .where(and(eq(functionCatalog.slug, "garcom"), eq(functionCatalog.active, true))).limit(1);
    assert.ok(garcom, "função fictícia Garçom deve estar disponível");
    const now = new Date();
    await db.insert(users).values([
      { id: hirerId, name: `Contratante telefone QA ${suffix}`, email: `phone-hirer-${suffix}@example.invalid`, hirer: true, demo: true },
      { id: workerId, name: `Profissional telefone QA ${suffix}`, email: `phone-worker-${suffix}@example.invalid`, worker: true, demo: true },
      { id: outsiderId, name: `Terceiro telefone QA ${suffix}`, email: `phone-outsider-${suffix}@example.invalid`, hirer: true, demo: true },
    ]);
    await db.insert(profiles).values([
      { userId: hirerId, displayName: `Contratante telefone QA ${suffix}`, city: "Limeira", neighborhood: "Centro" },
      { userId: workerId, displayName: `Profissional telefone QA ${suffix}`, city: "Limeira", neighborhood: "Centro" },
      { userId: outsiderId, displayName: `Terceiro telefone QA ${suffix}`, city: "Limeira", neighborhood: "Centro" },
    ]);
    await db.insert(establishments).values({ userId: hirerId, name: `Bistrô telefone QA ${suffix}`, city: "Limeira", neighborhood: "Centro" });
    await db.insert(workerFunctions).values({ userId: workerId, functionSlug: garcom.slug, level: "experiente", active: true });
    await db.insert(availabilityWindows).values({ userId: workerId, weekday: 5, startsAt: "18:00", endsAt: "23:00" });
    await db.insert(sessions).values(sessionTokens.map((sessionToken, index) => ({
      sessionToken,
      userId: userIds[index]!,
      expires: new Date(now.getTime() + 60 * 60_000),
    })));

    const makeVacancy = async (days: number) => {
      const date = localDatePlus(days);
      const result = await createVacancyForUser(hirerId, {
        title: `${TEST_TITLE} ${suffix} · ${days}`,
        type: "diaria",
        functionSlug: garcom.slug,
        description: "Cenário sintético local para verificar consentimento contextual de telefone.",
        workDate: date,
        startsAt: "18:00",
        endsAt: "23:00",
        endsNextDay: false,
        amount: "180,00",
        closesOn: localDatePlus(days - 1),
        publishWorkplaceAddress: false,
      });
      assert.equal(result.ok, true, "a fixture sintética pode criar a diária local");
      if (!result.ok) throw new Error("Falha na vaga sintética.");
      createdVacancyIds.push(result.id);
      const interest = await expressInterestForUser(workerId, result.id);
      assert.equal(interest.ok, true, "a conta fictícia consegue demonstrar interesse");
      if (!interest.ok) throw new Error("Falha na candidatura sintética.");
      const [interestRow] = await db.select({ id: vacancyInterests.id }).from(vacancyInterests)
        .where(and(eq(vacancyInterests.vacancyId, result.id), eq(vacancyInterests.workerUserId, workerId))).limit(1);
      assert.ok(interestRow);
      createdInterestIds.push(interestRow.id);
      return { vacancyId: result.id, interestId: interestRow.id };
    };

    const valid = await makeVacancy(5);
    const requested = await requestConversationForInterest(hirerId, valid.interestId);
    assert.equal(requested.ok, true);
    if (!requested.ok) throw new Error("Falha na conversa sintética.");
    const conversationId = requested.conversationId;
    createdConversationIds.push(conversationId);
    assert.equal((await transitionConversation(workerId, conversationId, "aceitar")).ok, true);
    const selected = await selectCandidateForOwner(hirerId, valid.vacancyId, valid.interestId);
    assert.equal(selected.ok, true);
    if (!selected.ok) throw new Error("Falha no compromisso sintético.");
    const commitmentId = selected.commitmentId;
    createdCommitmentIds.push(commitmentId);
    assert.equal((await acceptCommitmentForWorker(workerId, commitmentId)).ok, true);

    const pending = await makeVacancy(8);
    const pendingRequest = await requestConversationForInterest(hirerId, pending.interestId);
    assert.equal(pendingRequest.ok, true);
    if (!pendingRequest.ok) throw new Error("Falha na conversa pendente sintética.");
    createdConversationIds.push(pendingRequest.conversationId);
    const pendingSelection = await selectCandidateForOwner(hirerId, pending.vacancyId, pending.interestId);
    assert.equal(pendingSelection.ok, true);
    if (!pendingSelection.ok) throw new Error("Falha na proposta pendente sintética.");
    createdCommitmentIds.push(pendingSelection.commitmentId);

    const acceptedContext = { kind: "conversation" as const, id: conversationId };
    const commitmentContext = { kind: "commitment" as const, id: commitmentId };
    assert.equal((await savePhoneConsent(outsiderId, acceptedContext, PHONE_CONSENT_TEST_SENTINEL, true)).ok, false, "terceiro não pode declarar nem compartilhar telefone em contexto alheio");
    assert.deepEqual(await savePhoneConsent(hirerId, { kind: "conversation", id: pendingRequest.conversationId }, PHONE_CONSENT_TEST_SENTINEL, true), { ok: false, code: "ineligible" });
    assert.deepEqual(await savePhoneConsent(hirerId, { kind: "commitment", id: pendingSelection.commitmentId }, PHONE_CONSENT_TEST_SENTINEL, true), { ok: false, code: "ineligible" });
    assert.equal((await transitionConversation(workerId, pendingRequest.conversationId, "aceitar")).ok, true);
    assert.equal((await transitionConversation(hirerId, pendingRequest.conversationId, "encerrar")).ok, true);
    assert.equal(await getPhoneConsentView(hirerId, { kind: "conversation", id: pendingRequest.conversationId }), null, "conversa encerrada não exibe telefone");
    assert.deepEqual(await savePhoneConsent(hirerId, { kind: "conversation", id: pendingRequest.conversationId }, "", false), { ok: false, code: "ineligible" });

    const conversationUrl = url(`/conversas/${conversationId}`);
    const anonymousPage = await fetch(conversationUrl, { redirect: "manual" });
    assert.equal(anonymousPage.status, 307, "página com consentimento de telefone continua protegida por sessão");
    assert.equal(anonymousPage.headers.get("location"), "/entrar");
    const hirerPage = await fetch(conversationUrl, { headers: { cookie: hirerCookie } });
    assert.equal(hirerPage.status, 200, "participante autorizado abre conversa aceita por HTTP");
    const hirerHtml = await hirerPage.text();
    assert.ok(visibleText(hirerHtml).includes("Telefone nesta conversa"));
    const initialConsentCheckbox = hirerHtml.match(/<input type="checkbox" name="sharePhone"[^>]*>/)?.[0];
    assert.ok(initialConsentCheckbox, "formulário apresenta o checkbox de consentimento");
    assert.doesNotMatch(initialConsentCheckbox, /\bchecked(?:=|\s|>)/, "novo consentimento começa desligado no HTML renderizado");
    assert.equal(hirerHtml.includes(PHONE_CONSENT_TEST_SENTINEL), false, "número não é pré-preenchido no formulário do titular");
    const workerBeforeGrant = await fetch(conversationUrl, { headers: { cookie: workerCookie } });
    assert.equal(workerBeforeGrant.status, 200);
    const workerBeforeGrantHtml = await workerBeforeGrant.text();
    assert.equal(workerBeforeGrantHtml.includes("+55 (00) 00000-0000"), false, "contraparte não vê o telefone antes da autorização");
    assert.ok(visibleText(workerBeforeGrantHtml).includes("ainda não autorizou"));
    const grantForm = actionFormFromHtml(hirerHtml, conversationId);
    grantForm.set("phone", PHONE_CONSENT_TEST_SENTINEL);
    grantForm.set("sharePhone", "on");
    assert.deepEqual(await savePhoneConsent(hirerId, acceptedContext, "", true), { ok: false, code: "phone_required" }, "não concede sem número guardado");
    const granted = await submitAction(conversationUrl, grantForm, hirerCookie, origin);
    assert.equal(granted.status, 303, "autorização passa pela Server Action HTTP real");
    const grantLocation = granted.headers.get("location");
    assert.ok(grantLocation && new URL(grantLocation, origin).searchParams.get("phoneStatus") === "shared", `Server Action deve confirmar o consentimento; status seguro: ${grantLocation ? new URL(grantLocation, origin).searchParams.get("phoneStatus") : "sem redirecionamento"}`);
    assert.equal(granted.headers.get("location")?.includes(PHONE_CONSENT_TEST_SENTINEL), false, "número nunca vai à URL");

    const [storedContact] = await db.select({ encryptedPhone: privatePhoneContacts.encryptedPhone })
      .from(privatePhoneContacts).where(eq(privatePhoneContacts.userId, hirerId)).limit(1);
    assert.ok(storedContact);
    assert.equal(storedContact.encryptedPhone.includes(PHONE_CONSENT_TEST_SENTINEL), false, "o banco guarda somente ciphertext");
    assert.equal(decryptPhone(storedContact.encryptedPhone), normalizeBrazilianPhone(PHONE_CONSENT_TEST_SENTINEL));
    const [storedConsent] = await db.select({ revokedAt: phoneShareConsents.revokedAt }).from(phoneShareConsents)
      .where(and(eq(phoneShareConsents.ownerUserId, hirerId), eq(phoneShareConsents.conversationId, conversationId))).limit(1);
    assert.ok(storedConsent && storedConsent.revokedAt === null, "consentimento ativo deve ficar vinculado ao contexto aceito");
    const workerPhoneView = await getPhoneConsentView(workerId, acceptedContext);
    assert.ok(!workerPhoneView?.blocked && workerPhoneView?.counterpart.shared, "leitura de domínio deve liberar a contraparte autorizada");
    if (workerPhoneView && !workerPhoneView.blocked) assert.equal(workerPhoneView.counterpart.phone, "+55 (00) 00000-0000");
    assert.equal(await getPhoneConsentView(outsiderId, acceptedContext), null, "terceiro não recebe projeção de telefone do contexto");
    assert.deepEqual(await savePhoneConsent(workerId, acceptedContext, PHONE_CONSENT_TEST_SENTINEL_UPDATED, true), { ok: true, shared: true });
    const hirerPhoneView = await getPhoneConsentView(hirerId, acceptedContext);
    assert.ok(hirerPhoneView && !hirerPhoneView.blocked && hirerPhoneView.counterpart.shared, "cada titular pode autorizar seu próprio contato de forma independente");
    if (hirerPhoneView && !hirerPhoneView.blocked) assert.equal(hirerPhoneView.counterpart.phone, "+55 (00) 00000-0001");

    let workerPage = await fetch(conversationUrl, { headers: { cookie: workerCookie } });
    assert.equal(workerPage.status, 200);
    let workerHtml = await workerPage.text();
    assert.ok(workerHtml.includes("+55 (00) 00000-0000"), `a contraparte autorizada vê o sentinela sintético; painel=${workerHtml.includes("Telefone autorizado pela outra parte neste contexto:")}; título=${workerHtml.includes("Telefone nesta conversa")}; aviso=${visibleText(workerHtml).includes("ainda não autorizou")}; consentimento=${storedConsent.revokedAt === null}`);
    assert.equal(workerHtml.includes("@example.invalid"), false, "a tela não expõe e-mail de login");
    assert.equal(workerHtml.includes("/tel:"), false);

    const ownerAgain = await fetch(conversationUrl, { headers: { cookie: hirerCookie } });
    const ownerHtml = await ownerAgain.text();
    assert.ok(ownerHtml.includes("+55 (00) •••••-••00"), "titular vê somente a máscara do próprio número");
    assert.equal(ownerHtml.includes("00000-0000"), false, "titular não recebe o número completo no HTML desta tela");
    const revokeForm = actionFormFromHtml(ownerHtml, conversationId);
    revokeForm.set("phone", "");
    const revoked = await submitAction(conversationUrl, revokeForm, hirerCookie, origin);
    assert.equal(revoked.status, 303, "revogação passa pela Server Action HTTP real");
    workerPage = await fetch(conversationUrl, { headers: { cookie: workerCookie } });
    workerHtml = await workerPage.text();
    assert.equal(workerHtml.includes("+55 (00) 00000-0000"), false, "revogação remove futuras exibições");
    assert.ok(visibleText(workerHtml).includes("ainda não autorizou"));

    const commitmentPage = await fetch(url("/compromissos"), { headers: { cookie: hirerCookie } });
    assert.equal(commitmentPage.status, 200);
    const commitmentHtml = await commitmentPage.text();
    const grantCommitmentForm = actionFormFromHtml(commitmentHtml, commitmentId);
    grantCommitmentForm.set("phone", "");
    grantCommitmentForm.set("sharePhone", "on");
    assert.equal((await submitAction(url("/compromissos"), grantCommitmentForm, hirerCookie, origin)).status, 303, "consentimento de compromisso também é uma ação HTTP");
    const workerCommitments = await fetch(url("/compromissos"), { headers: { cookie: workerCookie } });
    assert.ok((await workerCommitments.text()).includes("+55 (00) 00000-0000"), "número aparece somente após confirmação bilateral do compromisso e autorização contextual");

    const updatedPhone = normalizeBrazilianPhone(PHONE_CONSENT_TEST_SENTINEL_UPDATED);
    assert.ok(updatedPhone);
    assert.deepEqual(await savePhoneConsent(hirerId, acceptedContext, PHONE_CONSENT_TEST_SENTINEL_UPDATED, true), { ok: true, shared: true });
    const commitmentOwnerView = await getPhoneConsentView(hirerId, commitmentContext);
    assert.equal(commitmentOwnerView?.blocked, false);
    if (commitmentOwnerView && !commitmentOwnerView.blocked) assert.equal(commitmentOwnerView.owner.shared, false, "trocar o número revoga consentimentos antigos em outros contextos");
    const commitmentBeforeRegrant = await getPhoneConsentView(workerId, commitmentContext);
    assert.equal(commitmentBeforeRegrant?.blocked === false && commitmentBeforeRegrant.counterpart.shared, false);
    assert.deepEqual(await savePhoneConsent(hirerId, commitmentContext, "", true), { ok: true, shared: true });
    const updatedView = await getPhoneConsentView(workerId, commitmentContext);
    assert.equal(updatedView?.blocked, false);
    if (updatedView && !updatedView.blocked) assert.equal(updatedView.counterpart.phone, "+55 (00) 00000-0001");

    for (const path of ["/", "/vagas", "/profissionais", "/conversas"]) {
      const response = await fetch(url(path), { headers: { cookie: hirerCookie } });
      if (response.status === 200) assert.equal((await response.text()).includes("00000-0001"), false, `${path} não expõe telefone em listagem/página pública`);
    }

    const blocked = await blockConversationParticipant(hirerId, conversationId);
    assert.equal(blocked.ok, true);
    assert.equal((await getPhoneConsentView(workerId, acceptedContext))?.blocked, true, "bloqueio impede exibição da conversa");
    assert.equal((await getPhoneConsentView(workerId, commitmentContext))?.blocked, true, "bloqueio impede exibição do compromisso entre a mesma dupla");
    const consents = await db.select({ revokedAt: phoneShareConsents.revokedAt }).from(phoneShareConsents)
      .where(and(eq(phoneShareConsents.ownerUserId, hirerId), inArray(phoneShareConsents.commitmentId, [commitmentId])));
    assert.ok(consents.length > 0 && consents.every((row) => row.revokedAt !== null), "bloqueio revoga consentimentos já concedidos para o par");
    assert.deepEqual(await savePhoneConsent(hirerId, commitmentContext, "", true), { ok: false, code: "blocked" });

    assert.equal((await cancelCommitmentByParticipant(workerId, commitmentId)).ok, true);
    assert.equal(await getPhoneConsentView(workerId, commitmentContext), null, "compromisso cancelado não mantém contexto de exibição");
    assert.deepEqual(await savePhoneConsent(hirerId, commitmentContext, "", false), { ok: false, code: "ineligible" });

    console.log("Consentimento de telefone verificado por HTTP e PostgreSQL locais: titularidade, checkbox desligado, gravação cifrada, exibição contextual, revogação, troca de número, bloqueio bilateral, estados pendentes/cancelados e ausência em listagens. Foi usado somente o número sentinela impossível da fixture local; nenhum valor foi registrado nos logs.");
  } finally {
    await db.transaction(async (tx) => {
      if (createdConversationIds.length) await tx.delete(conversationEvents).where(inArray(conversationEvents.conversationId, createdConversationIds));
      if (createdCommitmentIds.length) await tx.delete(commitmentEvents).where(inArray(commitmentEvents.commitmentId, createdCommitmentIds));
      if (createdConversationIds.length) await tx.delete(conversations).where(inArray(conversations.id, createdConversationIds));
      if (createdCommitmentIds.length) await tx.delete(commitments).where(inArray(commitments.id, createdCommitmentIds));
      if (createdInterestIds.length) await tx.delete(vacancyInterests).where(inArray(vacancyInterests.id, createdInterestIds));
      if (createdVacancyIds.length) await tx.delete(vacancies).where(inArray(vacancies.id, createdVacancyIds));
      await tx.delete(sessions).where(inArray(sessions.sessionToken, sessionTokens));
      await tx.delete(users).where(inArray(users.id, userIds));
    });
    await sql.end();
  }
}

verify().then(() => process.exit(0)).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Falha na verificação fictícia de telefone.");
  process.exit(1);
});
