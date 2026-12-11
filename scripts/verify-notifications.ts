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
  conversationMessages,
  conversations,
  establishments,
  functionCatalog,
  internalNotifications,
  profiles,
  sessions,
  users,
  vacancies,
  vacancyInterests,
  workerFunctions,
} from "../src/db/schema";
import { acceptCommitmentForWorker, cancelCommitmentByParticipant, selectCandidateForOwner } from "../src/server/commitments";
import { requestConversationForInterest, sendConversationMessage, transitionConversation } from "../src/server/conversations";
import { countUnreadNotifications, listInternalNotifications, markNotificationReadForUser } from "../src/server/internal-notifications";
import { createVacancyForUser, expressInterestForUser } from "../src/server/vacancies";

const PRIVATE_TITLE = "QA NOTIFICATION PRIVATE TITLE";
const PRIVATE_MESSAGE = "QA NOTIFICATION PRIVATE MESSAGE CONTENT";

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

function formDataFromHtml(html: string, predicate: (html: string) => boolean) {
  const form = [...html.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/g)].map((match) => match[0]).find(predicate);
  assert.ok(form, "formulário correspondente existe na página autenticada");
  const data = new FormData();
  for (const match of form.matchAll(/<input[^>]*type="hidden"[^>]*>/g)) {
    const tag = match[0];
    const name = tag.match(/\bname="([^"]*)"/)?.[1];
    const value = tag.match(/\bvalue="([^"]*)"/)?.[1] ?? "";
    if (name) data.append(decodeHtml(name), decodeHtml(value));
  }
  assert.ok([...data.keys()].some((name) => name.startsWith("$ACTION_")), "formulário usa Server Action real");
  return data;
}

async function submitAction(url: string, data: FormData, cookie: string, origin: URL) {
  const response = await fetch(url, { method: "POST", headers: { cookie, origin: origin.origin, accept: "text/html" }, body: data, redirect: "manual" });
  return { status: response.status, location: response.headers.get("location"), body: await response.text() };
}

async function verify() {
  if (process.env.DATABASE_URL) throw new Error("Execute sem DATABASE_URL herdada; o script lê somente .env.local.");
  if (existsSync(".env.local")) loadEnvFile(".env.local");
  const databaseUrl = new URL(process.env.DATABASE_URL ?? "");
  if (databaseUrl.protocol !== "postgres:" || databaseUrl.hostname !== "127.0.0.1" || databaseUrl.pathname !== "/novomec_demo") {
    throw new Error("Verificação restrita ao PostgreSQL fictício local novomec_demo.");
  }
  Reflect.set(process.env, "NODE_ENV", "development");
  Reflect.set(process.env, "DEMO_MODE", "true");
  const origin = new URL(process.env.VERIFY_ORIGIN ?? "http://127.0.0.1:3000");
  if (origin.protocol !== "http:" || origin.hostname !== "127.0.0.1") throw new Error("A verificação deve ficar em HTTP loopback.");
  const pageUrl = new URL("/avisos", origin).toString();
  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const hirerId = `verify-notice-hirer-${randomUUID()}`;
  const workerId = `verify-notice-worker-${randomUUID()}`;
  const outsiderId = `verify-notice-outsider-${randomUUID()}`;
  const userIds = [hirerId, workerId, outsiderId];
  const tokens = userIds.map(() => randomBytes(32).toString("hex"));
  const cookie = (index: number) => `authjs.session-token=${tokens[index]}`;
  const { db, sql } = connect(databaseUrl.href);
  const vacancyIds: string[] = [];
  const interestIds: string[] = [];
  const conversationIds: string[] = [];
  const commitmentIds: string[] = [];

  try {
    const [garcom] = await db.select({ slug: functionCatalog.slug }).from(functionCatalog)
      .where(and(eq(functionCatalog.slug, "garcom"), eq(functionCatalog.active, true))).limit(1);
    assert.ok(garcom, "catálogo fictício inclui Garçom");
    const now = new Date();
    await db.insert(users).values([
      { id: hirerId, name: `Contratante avisos QA ${suffix}`, email: `notice-hirer-${suffix}@example.invalid`, hirer: true, demo: true },
      { id: workerId, name: `Profissional avisos QA ${suffix}`, email: `notice-worker-${suffix}@example.invalid`, worker: true, demo: true },
      { id: outsiderId, name: `Terceiro avisos QA ${suffix}`, email: `notice-outsider-${suffix}@example.invalid`, hirer: true, demo: true },
    ]);
    await db.insert(profiles).values(userIds.map((userId, index) => ({
      userId,
      displayName: `${index === 0 ? "Contratante" : index === 1 ? "Profissional" : "Terceiro"} avisos QA ${suffix}`,
      city: "Limeira",
      neighborhood: "Centro",
    })));
    await db.insert(establishments).values({ userId: hirerId, name: `Restaurante avisos QA ${suffix}`, city: "Limeira", neighborhood: "Centro" });
    await db.insert(workerFunctions).values({ userId: workerId, functionSlug: garcom.slug, level: "experiente", active: true });
    await db.insert(availabilityWindows).values({ userId: workerId, weekday: 5, startsAt: "18:00", endsAt: "23:00" });
    await db.insert(sessions).values(tokens.map((sessionToken, index) => ({
      sessionToken,
      userId: userIds[index]!,
      expires: new Date(now.getTime() + 60 * 60_000),
    })));

    const emptyPage = await fetch(pageUrl, { headers: { cookie: cookie(0) } });
    assert.equal(emptyPage.status, 200, "página autenticada abre quando não existem avisos");
    assert.ok(visibleText(await emptyPage.text()).includes("Nenhum aviso por enquanto"));
    assert.equal((await fetch(pageUrl, { redirect: "manual" })).status, 307, "visitante é redirecionado ao login");
    const outsiderPage = await fetch(pageUrl, { headers: { cookie: cookie(2) } });
    assert.equal(outsiderPage.status, 200, "terceiro só pode consultar a própria caixa vazia");
    assert.ok(visibleText(await outsiderPage.text()).includes("Nenhum aviso por enquanto"));

    const createdVacancy = await createVacancyForUser(hirerId, {
      title: `${PRIVATE_TITLE} ${suffix}`,
      type: "diaria",
      functionSlug: garcom.slug,
      description: "Cenário fictício para testar avisos internos sem divulgação de dados privados.",
      workDate: localDatePlus(6),
      startsAt: "18:00",
      endsAt: "23:00",
      endsNextDay: false,
      amount: "180,00",
      closesOn: localDatePlus(5),
      publishWorkplaceAddress: false,
    });
    assert.equal(createdVacancy.ok, true);
    if (!createdVacancy.ok) throw new Error("Não foi possível criar a vaga sintética.");
    vacancyIds.push(createdVacancy.id);
    const interestResult = await expressInterestForUser(workerId, createdVacancy.id);
    assert.equal(interestResult.ok, true);
    const [interest] = await db.select({ id: vacancyInterests.id }).from(vacancyInterests)
      .where(and(eq(vacancyInterests.vacancyId, createdVacancy.id), eq(vacancyInterests.workerUserId, workerId))).limit(1);
    assert.ok(interest);
    interestIds.push(interest.id);
    assert.equal((await expressInterestForUser(workerId, createdVacancy.id)).ok, true, "repeat application is idempotent");
    const applicationNotices = (await listInternalNotifications(hirerId)).filter((item) => item.title === "Nova candidatura");
    assert.equal(applicationNotices.length, 1, "unique source prevents duplicate application notices");

    const conversation = await requestConversationForInterest(hirerId, interest.id);
    assert.equal(conversation.ok, true);
    if (!conversation.ok) throw new Error("Não foi possível criar a conversa sintética.");
    conversationIds.push(conversation.conversationId);
    assert.equal((await listInternalNotifications(workerId)).filter((item) => item.title === "Solicitação de conversa").length, 1);
    assert.equal((await transitionConversation(workerId, conversation.conversationId, "aceitar")).ok, true);
    assert.equal((await listInternalNotifications(hirerId)).filter((item) => item.title === "Conversa aceita").length, 1);
    const sent = await sendConversationMessage(workerId, conversation.conversationId, PRIVATE_MESSAGE);
    assert.equal(sent.ok, true);
    assert.equal((await listInternalNotifications(hirerId)).filter((item) => item.title === "Nova mensagem").length, 1);

    const selected = await selectCandidateForOwner(hirerId, createdVacancy.id, interest.id);
    assert.equal(selected.ok, true);
    if (!selected.ok) throw new Error("Não foi possível criar o compromisso sintético.");
    commitmentIds.push(selected.commitmentId);
    assert.equal((await listInternalNotifications(workerId)).filter((item) => item.title === "Proposta de compromisso").length, 1);
    assert.equal((await acceptCommitmentForWorker(workerId, selected.commitmentId)).ok, true);
    assert.equal((await listInternalNotifications(hirerId)).filter((item) => item.title === "Compromisso confirmado").length, 1);
    assert.equal((await cancelCommitmentByParticipant(hirerId, selected.commitmentId)).ok, true);
    assert.equal((await listInternalNotifications(workerId)).filter((item) => item.title === "Compromisso cancelado").length, 1);

    const hirerPage = await fetch(pageUrl, { headers: { cookie: cookie(0) } });
    assert.equal(hirerPage.status, 200);
    const hirerHtml = await hirerPage.text();
    assert.ok(visibleText(hirerHtml).includes("Não lido"));
    assert.equal(hirerHtml.includes(PRIVATE_TITLE), false, "aviso não inclui título livre da vaga");
    assert.equal(hirerHtml.includes(PRIVATE_MESSAGE), false, "aviso não inclui conteúdo de mensagem");
    assert.equal(hirerHtml.includes("@example.invalid"), false, "aviso não inclui e-mail");
    assert.equal(hirerHtml.includes("wa.me"), false, "aviso não cria link externo de contato");
    assert.equal(hirerHtml.includes("workplaceAddress"), false, "aviso não inclui endereço");

    const hirerApplication = (await listInternalNotifications(hirerId)).find((item) => item.title === "Nova candidatura");
    assert.ok(hirerApplication);
    assert.equal(await markNotificationReadForUser(outsiderId, hirerApplication.id), false, "service nega leitura por terceiro");
    const unauthorizedForm = formDataFromHtml(hirerHtml, (form) => form.includes(`value="${hirerApplication.id}"`));
    const deniedAction = await submitAction(pageUrl, unauthorizedForm, cookie(2), origin);
    assert.equal(deniedAction.status, 200, "Server Action retorna estado seguro sem navegação completa");
    assert.equal(deniedAction.location, null, "leitura negada não redireciona a rota");
    assert.ok(deniedAction.body.includes("Esse aviso já foi atualizado ou não está disponível"), "destinatário alheio recebe erro genérico");
    assert.equal(await countUnreadNotifications(hirerId), 4, "terceiro não alterou a leitura da contraparte");

    const authorizedForm = formDataFromHtml(hirerHtml, (form) => form.includes(`value="${hirerApplication.id}"`));
    const markedAction = await submitAction(pageUrl, authorizedForm, cookie(0), origin);
    assert.equal(markedAction.status, 200, "destinatário marca aviso pela Server Action HTTP sem perder o contexto");
    assert.equal(markedAction.location, null);
    assert.ok(markedAction.body.includes("Aviso marcado como lido."));
    const updatedHirerPage = await fetch(pageUrl, { headers: { cookie: cookie(0) } });
    assert.ok(visibleText(await updatedHirerPage.text()).includes("Lido"));
    assert.equal(await countUnreadNotifications(hirerId), 3);
    assert.equal(await markNotificationReadForUser(hirerId, hirerApplication.id), false, "marcar novamente é idempotente");

    const workerPage = await fetch(pageUrl, { headers: { cookie: cookie(1) } });
    const workerHtml = await workerPage.text();
    const markAllForm = formDataFromHtml(workerHtml, (form) => form.includes("Marcar todos como lidos"));
    const markedAll = await submitAction(pageUrl, markAllForm, cookie(1), origin);
    assert.equal(markedAll.status, 200, "marcação em lote retorna estado sem navegação completa");
    assert.equal(markedAll.location, null);
    assert.ok(markedAll.body.includes("Todos os avisos foram marcados como lidos."));
    assert.equal(await countUnreadNotifications(workerId), 0, "ação marca todos os avisos do próprio destinatário");
    assert.equal(await countUnreadNotifications(hirerId), 3, "marcação em lote do trabalhador não altera avisos do contratante");

    const [persisted] = await db.select({ readAt: internalNotifications.readAt })
      .from(internalNotifications).where(eq(internalNotifications.id, hirerApplication.id)).limit(1);
    assert.ok(persisted?.readAt instanceof Date, "estado lido persiste no PostgreSQL");

    console.log("Avisos internos verificados por HTTP e PostgreSQL locais: candidatura, conversa, mensagem genérica, proposta/aceite/cancelamento, deduplicação, vazio/não lido/lido, ação de leitura por destinatário, terceiro negado e privacidade de texto, e-mail, endereço e telefone. Foram usados somente contas e conteúdo fictícios.");
  } finally {
    if (commitmentIds.length) {
      await db.delete(commitmentEvents).where(inArray(commitmentEvents.commitmentId, commitmentIds));
      await db.delete(commitments).where(inArray(commitments.id, commitmentIds));
    }
    if (conversationIds.length) {
      await db.delete(conversationMessages).where(inArray(conversationMessages.conversationId, conversationIds));
      await db.delete(conversationEvents).where(inArray(conversationEvents.conversationId, conversationIds));
      await db.delete(conversations).where(inArray(conversations.id, conversationIds));
    }
    if (interestIds.length) await db.delete(vacancyInterests).where(inArray(vacancyInterests.id, interestIds));
    if (vacancyIds.length) await db.delete(vacancies).where(inArray(vacancies.id, vacancyIds));
    await db.delete(sessions).where(inArray(sessions.sessionToken, tokens));
    await db.delete(establishments).where(eq(establishments.userId, hirerId));
    await db.delete(profiles).where(inArray(profiles.userId, userIds));
    await db.delete(workerFunctions).where(eq(workerFunctions.userId, workerId));
    await db.delete(availabilityWindows).where(eq(availabilityWindows.userId, workerId));
    await db.delete(users).where(inArray(users.id, userIds));
    await sql.end();
  }
}

verify().then(() => process.exit(0)).catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
