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
  profiles,
  participantBlocks,
  sessions,
  users,
  vacancies,
  vacancyInterests,
  workerFunctions,
} from "../src/db/schema";

function localDatePlus(days: number) {
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year ?? 2026, (month ?? 1) - 1, (day ?? 1) + days, 12)).toISOString().slice(0, 10);
}

function visibleText(html: string) {
  return html.replace(/<!--[^]*?-->/g, " ").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
}

function decodeHtml(value: string) {
  return value.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}

function actionFormFromHtml(html: string, expectedValue: string, formMarker?: string) {
  const candidateForm = [...html.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/g)]
    .map((match) => match[0])
    .find((form) => form.includes(`value="${expectedValue}"`) && (!formMarker || form.includes(formMarker)));
  assert.ok(candidateForm, `formulário server action deve conter ${expectedValue}`);
  const data = new FormData();
  for (const match of candidateForm.matchAll(/<input[^>]*type="hidden"[^>]*>/g)) {
    const tag = match[0];
    const name = tag.match(/\bname="([^"]*)"/)?.[1];
    const value = tag.match(/\bvalue="([^"]*)"/)?.[1] ?? "";
    if (name) data.append(decodeHtml(name), decodeHtml(value));
  }
  assert.ok([...data.keys()].some((name) => name.startsWith("$ACTION_")), "formulário inclui a Server Action real");
  return data;
}

async function submitAction(url: string, data: FormData, cookie: string, origin: URL) {
  return fetch(url, {
    method: "POST",
    headers: { cookie, origin: origin.origin, accept: "text/html" },
    body: data,
    redirect: "manual",
  });
}

function copyFormData(source: FormData) {
  const copy = new FormData();
  source.forEach((value, key) => copy.append(key, value));
  return copy;
}

async function verify() {
  if (process.env.DATABASE_URL) throw new Error("Execute sem DATABASE_URL herdada; o script lê somente .env.local.");
  if (existsSync(".env.local")) loadEnvFile(".env.local");
  const databaseUrl = new URL(process.env.DATABASE_URL ?? "");
  if (databaseUrl.protocol !== "postgres:" || databaseUrl.hostname !== "127.0.0.1" || databaseUrl.pathname !== "/novomec_demo") {
    throw new Error("Verificação restrita ao PostgreSQL fictício local novomec_demo.");
  }
  const origin = new URL(process.env.VERIFY_ORIGIN ?? "http://127.0.0.1:3000");
  if (origin.protocol !== "http:" || origin.hostname !== "127.0.0.1") throw new Error("A aplicação de verificação deve estar em loopback HTTP.");
  const url = (path: string) => new URL(path, origin).toString();
  Reflect.set(process.env, "NODE_ENV", "development");
  Reflect.set(process.env, "DEMO_MODE", "true");

  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const ownerId = `verify-conversation-hirer-${randomUUID()}`;
  const otherOwnerId = `verify-conversation-outsider-${randomUUID()}`;
  const workerIds = [randomUUID(), randomUUID()].map((id) => `verify-conversation-worker-${id}`);
  const userIds = [ownerId, otherOwnerId, ...workerIds];
  const sessionTokens = Array.from({ length: userIds.length }, () => randomBytes(32).toString("hex"));
  const residentialMarker = `CASA-PRIVADA-NAO-EXIBIR-${suffix}`;
  const { db, sql } = connect(databaseUrl.href);
  const createdVacancyIds: string[] = [];

  try {
    const [garcom] = await db.select({ slug: functionCatalog.slug }).from(functionCatalog)
      .where(and(eq(functionCatalog.slug, "garcom"), eq(functionCatalog.active, true))).limit(1);
    assert.ok(garcom, "catálogo fictício deve ter Garçom ativo");
    const now = new Date();
    const workDate = localDatePlus(5);

    await db.insert(users).values([
      { id: ownerId, name: `Contratante conversa QA ${suffix}`, email: `conversation-hirer-${suffix}@example.invalid`, hirer: true, demo: true },
      { id: otherOwnerId, name: `Terceiro QA ${suffix}`, email: `conversation-outsider-${suffix}@example.invalid`, hirer: true, demo: true },
      ...workerIds.map((id, index) => ({ id, name: `Profissional conversa QA ${index + 1} ${suffix}`, email: `conversation-worker-${suffix}-${index}@example.invalid`, worker: true, demo: true })),
    ]);
    await db.insert(profiles).values([
      { userId: ownerId, displayName: `Contratante conversa QA ${suffix}`, city: "Limeira", neighborhood: "Centro", street: `${residentialMarker} da conta contratante`, streetNumber: "999" },
      { userId: otherOwnerId, displayName: `Terceiro QA ${suffix}`, city: "Limeira", neighborhood: "Centro" },
      ...workerIds.map((id, index) => ({
        userId: id,
        displayName: `Profissional conversa QA ${index + 1} ${suffix}`,
        city: "Limeira",
        neighborhood: "Centro",
        street: `${residentialMarker} do perfil ${index + 1}`,
        streetNumber: "998",
      })),
    ]);
    await db.insert(establishments).values({
      userId: ownerId,
      name: `Bistrô de conversa QA ${suffix}`,
      city: "Limeira",
      neighborhood: "Centro",
      street: "Rua Comercial Fictícia",
      streetNumber: "101",
      state: "SP",
    });
    await db.insert(workerFunctions).values(workerIds.map((userId) => ({ userId, functionSlug: garcom.slug, level: "experiente" as const, active: true })));
    await db.insert(availabilityWindows).values(workerIds.map((userId) => ({ userId, weekday: 5, startsAt: "18:00", endsAt: "23:00" })));
    await db.insert(sessions).values(sessionTokens.map((sessionToken, index) => ({
      sessionToken,
      userId: userIds[index]!,
      expires: new Date(now.getTime() + 60 * 60_000),
    })));

    const { createVacancyForUser, expressInterestForUser, withdrawInterestForUser } = await import("../src/server/vacancies");
    const { MESSAGE_RATE_LIMIT, requestConversationForInterest, sendConversationMessage, transitionConversation } = await import("../src/server/conversations");
    const { selectCandidateForOwner } = await import("../src/server/commitments");
    const makeVacancy = async (title: string) => {
      const result = await createVacancyForUser(ownerId, {
        title,
        type: "diaria",
        functionSlug: garcom.slug,
        description: `Turno fictício para teste de conversa ${suffix}.`,
        workDate,
        startsAt: "18:00",
        endsAt: "23:00",
        endsNextDay: false,
        amount: "180,00",
        closesOn: localDatePlus(4),
        publishWorkplaceAddress: false,
      });
      assert.equal(result.ok, true, "contratante fictício publica uma vaga válida");
      if (!result.ok) throw new Error("Falha ao criar vaga de teste.");
      createdVacancyIds.push(result.id);
      return result.id;
    };
    const vacancyA = await makeVacancy(`Vaga conversa contratante QA ${suffix}`);
    const vacancyB = await makeVacancy(`Vaga conversa trabalhador QA ${suffix}`);
    const interest = async (workerId: string, vacancyId: string) => {
      const result = await expressInterestForUser(workerId, vacancyId);
      assert.equal(result.ok, true, "trabalhador fictício demonstra interesse pela vaga");
      const [row] = await db.select({ id: vacancyInterests.id }).from(vacancyInterests)
        .where(and(eq(vacancyInterests.vacancyId, vacancyId), eq(vacancyInterests.workerUserId, workerId))).limit(1);
      assert.ok(row);
      return row.id;
    };
    const firstInterestId = await interest(workerIds[0]!, vacancyA);
    const refusedInterestId = await interest(workerIds[0]!, vacancyB);
    const raceInterestId = await interest(workerIds[1]!, vacancyA);

    const cookie = (index: number) => `authjs.session-token=${sessionTokens[index]}`;
    const ownerCookie = cookie(0);
    const outsiderCookie = cookie(1);
    const workerCookie = cookie(2);
    const secondWorkerCookie = cookie(3);
    const candidateUrl = url(`/vagas/minhas/${vacancyA}/candidaturas`);
    const ownerPageResponse = await fetch(candidateUrl, { headers: { cookie: ownerCookie } });
    assert.equal(ownerPageResponse.status, 200, "contratante titular abre as candidaturas");
    const ownerPage = await ownerPageResponse.text();
    assert.ok(visibleText(ownerPage).includes(`Profissional conversa QA 1 ${suffix}`));
    assert.ok(visibleText(ownerPage).includes("Solicitar conversa"));
    assert.equal(ownerPage.includes(residentialMarker), false, "a tela de candidaturas omite endereços privados");
    const outsiderCandidatePage = await fetch(candidateUrl, { headers: { cookie: outsiderCookie }, redirect: "manual" });
    assert.equal(outsiderCandidatePage.status, 404, "outro contratante não abre candidaturas privadas");

    const ownerRequestForm = actionFormFromHtml(ownerPage, firstInterestId, 'name="returnTo"');
    const forgedRequest = await submitAction(candidateUrl, ownerRequestForm, outsiderCookie, origin);
    assert.equal(forgedRequest.status, 303, "a Server Action retorna falha recuperável para terceiro");
    assert.equal(new URL(forgedRequest.headers.get("location")!, origin).searchParams.get("erro"), "conversa");
    const deniedThirdPartyRequest = await requestConversationForInterest(otherOwnerId, firstInterestId);
    assert.equal(deniedThirdPartyRequest.ok, false, "terceiro não cria conversa usando ID de candidatura alheia");

    const ownerRequest = await submitAction(candidateUrl, ownerRequestForm, ownerCookie, origin);
    assert.equal(ownerRequest.status, 303, "solicitação do contratante passa pela Server Action HTTP");
    const conversationUrl = new URL(ownerRequest.headers.get("location")!, origin);
    const conversationId = conversationUrl.pathname.split("/").at(-1)!;
    assert.match(conversationId, /^[0-9a-f-]{36}$/i);
    const duplicateRequest = await requestConversationForInterest(ownerId, firstInterestId);
    assert.equal(duplicateRequest.ok, true);
    assert.equal(duplicateRequest.created, false, "nova tentativa retorna a solicitação existente sem reabri-la");
    assert.equal(duplicateRequest.conversationId, conversationId);
    const firstEvents = await db.select().from(conversationEvents).where(eq(conversationEvents.conversationId, conversationId));
    assert.equal(firstEvents.length, 1, "tentativa duplicada não duplica auditoria");

    const requesterView = await fetch(conversationUrl, { headers: { cookie: ownerCookie } });
    assert.equal(requesterView.status, 200);
    const requesterHtml = await requesterView.text();
    assert.ok(visibleText(requesterHtml).includes("aguardando a resposta da contraparte"));
    assert.equal(requesterHtml.includes("Aceitar conversa"), false, "quem solicitou não pode aceitar a própria solicitação");
    assert.equal(requesterHtml.includes(residentialMarker), false, "a conversa não serializa endereço residencial");
    assert.equal(requesterHtml.includes("@example.invalid"), false, "a conversa não serializa e-mail de login");
    assert.equal(visibleText(requesterHtml).includes("Sua mensagem"), false, "conversa pendente não permite enviar mensagem");
    assert.equal((await sendConversationMessage(ownerId, conversationId, "não enviar antes do aceite")).ok, false, "serviço bloqueia mensagens antes do aceite");
    const outsiderConversationPage = await fetch(conversationUrl, { headers: { cookie: outsiderCookie }, redirect: "manual" });
    assert.equal(outsiderConversationPage.status, 404, "página da conversa retorna 404 para não participante");

    const workerPendingResponse = await fetch(conversationUrl, { headers: { cookie: workerCookie } });
    assert.equal(workerPendingResponse.status, 200, "a contraparte abre a solicitação");
    const workerPendingHtml = await workerPendingResponse.text();
    assert.ok(visibleText(workerPendingHtml).includes("Aceitar conversa"));
    assert.ok(visibleText(workerPendingHtml).includes("Recusar"));
    assert.ok(visibleText(workerPendingHtml).includes("Responda à solicitação"), "o destinatário recebe texto orientado ao que precisa fazer");
    const acceptForm = actionFormFromHtml(workerPendingHtml, conversationId);
    const forgedTransition = await submitAction(conversationUrl.toString(), acceptForm, outsiderCookie, origin);
    assert.equal(forgedTransition.status, 303, "POST forjado por terceiro retorna rejeição recuperável");
    assert.equal(new URL(forgedTransition.headers.get("location")!, origin).searchParams.get("erro"), "transicao");
    assert.equal((await db.select().from(conversations).where(eq(conversations.id, conversationId)).limit(1))[0]?.status, "solicitada", "terceiro não muda o estado");

    const accepted = await submitAction(conversationUrl.toString(), acceptForm, workerCookie, origin);
    assert.equal(accepted.status, 303, "aceite explícito da contraparte passa pela Server Action HTTP");
    assert.match(accepted.headers.get("location") ?? "", /aceitar=1/);
    const acceptedPageResponse = await fetch(conversationUrl, { headers: { cookie: ownerCookie } });
    const acceptedHtml = await acceptedPageResponse.text();
    assert.ok(visibleText(acceptedHtml).includes("As duas partes aceitaram"));
    assert.ok(visibleText(acceptedHtml).includes("Sua mensagem"), "conversa aceita apresenta campo de mensagem rotulado");
    assert.ok(visibleText(acceptedHtml).includes("Até 2.000 caracteres"));
    assert.equal(visibleText(acceptedHtml).includes("Encerrar compromisso"), false, "a conversa não se confunde com o compromisso");
    assert.equal((acceptedHtml.match(/<main\b/g) ?? []).length, 1, "detalhe usa o landmark main único do layout");
    const [acceptedRow] = await db.select().from(conversations).where(eq(conversations.id, conversationId)).limit(1);
    assert.equal(acceptedRow?.status, "aceita");
    assert.ok((await db.select().from(conversationEvents).where(eq(conversationEvents.conversationId, conversationId))).some((event) => event.type === "aceita" && event.actorUserId === workerIds[0]));
    assert.equal((await db.select().from(commitments).where(eq(commitments.interestId, firstInterestId))).length, 0, "aceitar conversa não cria compromisso");

    const messageForm = actionFormFromHtml(acceptedHtml, conversationId, 'name="message"');
    const forgedMessage = await sendConversationMessage(otherOwnerId, conversationId, "Mensagem de terceiro que não deve ser salva");
    assert.equal(forgedMessage.ok, false, "serviço de mensagem rejeita participante alheio");
    if (!forgedMessage.ok) assert.equal(forgedMessage.code, "forbidden");
    assert.equal((await db.select().from(conversationMessages).where(eq(conversationMessages.conversationId, conversationId))).length, 0, "tentativa de terceiro não persiste conteúdo");
    assert.equal((await sendConversationMessage(ownerId, conversationId, " ")).ok, false, "mensagem vazia é rejeitada");
    assert.equal((await sendConversationMessage(ownerId, conversationId, "x".repeat(2001))).ok, false, "mensagem acima do limite é rejeitada no servidor");
    const firstMessage = "<script>alert(1)</script>\nMensagem fictícia, sem contato.";
    messageForm.set("message", firstMessage);
    const postedMessage = await submitAction(conversationUrl.toString(), messageForm, ownerCookie, origin);
    assert.equal(postedMessage.status, 200, "mensagem simples é enviada pela Server Action HTTP");
    const savedMessageRows = await db.select().from(conversationMessages).where(eq(conversationMessages.conversationId, conversationId));
    assert.equal(savedMessageRows.length, 1, "somente um registro foi persistido pelo envio HTTP");
    assert.equal(savedMessageRows[0]?.body, firstMessage.trim(), "o conteúdo é preservado como texto puro");
    const pageAfterMessage = await fetch(conversationUrl, { headers: { cookie: ownerCookie } });
    const pageAfterMessageHtml = await pageAfterMessage.text();
    assert.ok(pageAfterMessageHtml.includes("&lt;script&gt;alert(1)&lt;/script&gt;"), "texto com sinais de HTML é escapado na renderização");
    assert.equal(pageAfterMessageHtml.includes("<script>alert(1)</script>"), false, "mensagem não vira HTML executável");
    const thirdPartyInbox = await fetch(url("/conversas"), { headers: { cookie: outsiderCookie } });
    assert.equal(thirdPartyInbox.status, 200, "caixa de entrada carrega a lista autorizada do usuário");
    const thirdPartyInboxHtml = await thirdPartyInbox.text();
    assert.equal(thirdPartyInboxHtml.includes(`Vaga conversa contratante QA ${suffix}`), false, "caixa de entrada de terceiro não mostra conversa alheia");
    assert.equal(thirdPartyInboxHtml.includes(residentialMarker), false, "caixa de entrada não expõe endereço residencial");
    const ownerInbox = await fetch(url("/conversas"), { headers: { cookie: ownerCookie } });
    assert.equal(ownerInbox.status, 200);
    const ownerInboxHtml = await ownerInbox.text();
    assert.ok(visibleText(ownerInboxHtml).includes(`Vaga conversa contratante QA ${suffix}`), "a conversa aparece na caixa de entrada da parte autorizada");
    assert.equal(ownerInboxHtml.includes(residentialMarker), false);

    const historicRows = Array.from({ length: 35 }, (_, index) => ({
      conversationId,
      senderUserId: index % 2 === 0 ? ownerId : workerIds[0]!,
      body: `Mensagem histórica fictícia ${String(index).padStart(2, "0")}`,
      createdAt: new Date(now.getTime() - 3_600_000 + index * 1000),
    }));
    await db.insert(conversationMessages).values(historicRows);
    const pagedView = await fetch(conversationUrl, { headers: { cookie: workerCookie } });
    const pagedHtml = await pagedView.text();
    assert.ok(visibleText(pagedHtml).includes("Mensagem histórica fictícia 34"));
    assert.equal(visibleText(pagedHtml).includes("Mensagem histórica fictícia 00"), false, "primeira página não excede o limite de 30 mensagens");
    const olderHref = pagedHtml.match(/href="([^"]*before=[^"]*)"[^>]*>Carregar mensagens anteriores/)?.[1];
    assert.ok(olderHref, "histórico oferece cursor para carregar itens anteriores");
    const olderUrl = new URL(decodeHtml(olderHref), origin);
    const olderView = await fetch(olderUrl, { headers: { cookie: workerCookie } });
    const olderHtml = await olderView.text();
    assert.ok(visibleText(olderHtml).includes("Mensagem histórica fictícia 00"), "cursor alcança mensagens mais antigas");
    assert.equal(visibleText(olderHtml).includes("Mensagem histórica fictícia 34"), false, "páginas por cursor não se sobrepõem");
    const invalidCursor = await fetch(url(`/conversas/${conversationId}?before=inv%C3%A1lido`), { headers: { cookie: workerCookie } });
    assert.ok(visibleText(await invalidCursor.text()).includes("marcador do histórico não é válido"), "cursor malformado gera estado recuperável");

    const rateBase = new Date(Date.now() + 500);
    for (let index = 1; index < MESSAGE_RATE_LIMIT; index += 1) {
      const result = await sendConversationMessage(ownerId, conversationId, `Limite de teste ${index}`, new Date(rateBase.getTime() + index));
      assert.equal(result.ok, true, "envios dentro do limite configurado são aceitos");
    }
    const rateLimited = await sendConversationMessage(ownerId, conversationId, "Envio acima do limite", new Date(rateBase.getTime() + MESSAGE_RATE_LIMIT + 1));
    assert.equal(rateLimited.ok, false);
    if (!rateLimited.ok) assert.equal(rateLimited.code, "rate", "excesso temporário recebe bloqueio específico");

    const blockForm = actionFormFromHtml(acceptedHtml, conversationId, "Bloquear novas mensagens");
    const unconfirmedBlock = await submitAction(conversationUrl.toString(), copyFormData(blockForm), workerCookie, origin);
    assert.equal(unconfirmedBlock.status, 303, "bloqueio sem confirmação retorna estado recuperável");
    assert.equal(new URL(unconfirmedBlock.headers.get("location")!, origin).searchParams.get("erro"), "bloqueio");
    assert.equal((await db.select().from(participantBlocks).where(eq(participantBlocks.sourceConversationId, conversationId))).length, 0, "bloqueio exige confirmação explícita");
    blockForm.append("confirmBlock", "on");
    const blockedResponse = await submitAction(conversationUrl.toString(), blockForm, workerCookie, origin);
    assert.equal(blockedResponse.status, 303, "parte pode bloquear novos envios após confirmar");
    assert.equal((await db.select().from(participantBlocks).where(eq(participantBlocks.sourceConversationId, conversationId))).length, 1, "bloqueio persiste o autor e o contexto");
    const blockedPage = await fetch(conversationUrl, { headers: { cookie: ownerCookie } });
    const blockedPageHtml = await blockedPage.text();
    assert.ok(visibleText(blockedPageHtml).includes("O envio está bloqueado para esta dupla"));
    assert.equal(visibleText(blockedPageHtml).includes("Enviar mensagem"), false, "interface desativa o compositor depois do bloqueio");
    const sendAfterBlock = await sendConversationMessage(ownerId, conversationId, "Não deve ser gravada");
    assert.equal(sendAfterBlock.ok, false);
    if (!sendAfterBlock.ok) assert.equal(sendAfterBlock.code, "blocked");
    const messageCountAfterBlock = (await db.select().from(conversationMessages).where(eq(conversationMessages.conversationId, conversationId))).length;
    assert.equal(messageCountAfterBlock, 1 + historicRows.length + MESSAGE_RATE_LIMIT - 1, "bloqueio rejeita o envio sem adicionar mensagem");
    const repeatedAcceptance = await submitAction(conversationUrl.toString(), acceptForm, workerCookie, origin);
    assert.equal(repeatedAcceptance.status, 303);
    assert.equal(new URL(repeatedAcceptance.headers.get("location")!, origin).searchParams.get("erro"), "transicao", "uma segunda resposta é rejeitada com estado claro");
    assert.equal((await db.select().from(conversationEvents).where(eq(conversationEvents.conversationId, conversationId))).length, 2, "resposta duplicada não repete evento");

    const closeForm = actionFormFromHtml(acceptedHtml, conversationId);
    const closed = await submitAction(conversationUrl.toString(), closeForm, ownerCookie, origin);
    assert.equal(closed.status, 303, "participante pode encerrar uma conversa aceita");
    assert.match(closed.headers.get("location") ?? "", /encerrar=1/);
    const closedRow = await db.select().from(conversationEvents).where(eq(conversationEvents.conversationId, conversationId));
    assert.equal(closedRow.length, 3, "solicitação, aceite e encerramento têm trilha única");
    assert.ok(closedRow.some((event) => event.type === "encerrada" && event.actorUserId === ownerId));
    assert.equal((await sendConversationMessage(ownerId, conversationId, "Não enviar após encerramento")).ok, false, "conversa encerrada preserva o histórico mas não aceita novos envios");
    assert.equal((await transitionConversation(workerIds[0]!, conversationId, "encerrar")).ok, false, "encerramento terminal não pode ser repetido");

    const selectedVacancy = await makeVacancy(`Vaga seleção e conversa QA ${suffix}`);
    const selectedInterestId = await interest(workerIds[0]!, selectedVacancy);
    const selection = await selectCandidateForOwner(ownerId, selectedVacancy, selectedInterestId);
    assert.equal(selection.ok, true, "contratante fictício seleciona a candidatura ativa");
    if (!selection.ok) throw new Error("Falha ao criar o compromisso de controle.");
    assert.equal((await db.select().from(conversations).where(eq(conversations.interestId, selectedInterestId))).length, 0, "seleção e compromisso não criam conversa implicitamente");
    const [beforeConversationRequest] = await db.select().from(commitments).where(eq(commitments.interestId, selectedInterestId)).limit(1);
    assert.ok(beforeConversationRequest);
    const ownerCommitmentsResponse = await fetch(url("/compromissos"), { headers: { cookie: ownerCookie } });
    const ownerCommitmentsHtml = await ownerCommitmentsResponse.text();
    assert.ok(visibleText(ownerCommitmentsHtml).includes("não autorizam uma conversa automaticamente"));
    const selectedRequestForm = actionFormFromHtml(ownerCommitmentsHtml, selectedInterestId);
    const selectedConversationResponse = await submitAction(url("/compromissos"), selectedRequestForm, ownerCookie, origin);
    assert.equal(selectedConversationResponse.status, 303, "contratante pode solicitar conversa no contexto da candidatura selecionada");
    const selectedConversationId = new URL(selectedConversationResponse.headers.get("location")!, origin).pathname.split("/").at(-1)!;
    assert.equal((await db.select().from(conversations).where(eq(conversations.interestId, selectedInterestId))).length, 1);
    assert.equal((await transitionConversation(workerIds[0]!, selectedConversationId, "aceitar")).ok, false, "bloqueio impede aceitar conversa futura com a mesma contraparte");
    const [afterConversationRequest] = await db.select().from(commitments).where(eq(commitments.interestId, selectedInterestId)).limit(1);
    assert.equal(afterConversationRequest?.id, beforeConversationRequest.id);
    assert.equal(afterConversationRequest?.status, beforeConversationRequest.status, "solicitação não altera o compromisso pendente");
    const acceptedInbox = await fetch(url("/conversas"), { headers: { cookie: ownerCookie }, redirect: "manual" });
    assert.equal(acceptedInbox.status, 200, "a caixa de entrada autenticada exibe conversas do participante");
    assert.match(selectedConversationId, /^[0-9a-f-]{36}$/i);

    const workerInterestsResponse = await fetch(url("/vagas/interesses"), { headers: { cookie: workerCookie } });
    assert.equal(workerInterestsResponse.status, 200, "trabalhador abre sua lista de interesses");
    const workerInterestsHtml = await workerInterestsResponse.text();
    assert.ok(visibleText(workerInterestsHtml).includes("Solicitar conversa"), "trabalhador vê solicitação separada do interesse");
    const workerRequestForm = actionFormFromHtml(workerInterestsHtml, refusedInterestId);
    const workerRequestResponse = await submitAction(url("/vagas/interesses"), workerRequestForm, workerCookie, origin);
    assert.equal(workerRequestResponse.status, 303, "trabalhador também pode iniciar solicitação pela Server Action");
    const refusedUrl = new URL(workerRequestResponse.headers.get("location")!, origin);
    const refusedId = refusedUrl.pathname.split("/").at(-1)!;
    const ownerRefusalView = await fetch(refusedUrl, { headers: { cookie: ownerCookie } });
    const ownerRefusalHtml = await ownerRefusalView.text();
    assert.ok(visibleText(ownerRefusalHtml).includes("Recusar"), "contratante contraparte pode recusar");
    const refuseForm = actionFormFromHtml(ownerRefusalHtml, refusedId, "Recusar");
    const refusal = await submitAction(refusedUrl.toString(), refuseForm, ownerCookie, origin);
    assert.equal(refusal.status, 303, "recusa explícita passa pela Server Action HTTP");
    const refusedEvents = await db.select().from(conversationEvents).where(eq(conversationEvents.conversationId, refusedId));
    assert.equal(refusedEvents.length, 2);
    assert.ok(refusedEvents.some((event) => event.type === "recusada" && event.actorUserId === ownerId));
    assert.equal((await transitionConversation(workerIds[0]!, refusedId, "aceitar")).ok, false, "solicitação recusada é terminal nesta etapa");
    assert.equal((await sendConversationMessage(ownerId, refusedId, "Não enviar após recusa")).ok, false, "conversa recusada nunca aceita mensagem");

    const parallelRequests = await Promise.all([
      requestConversationForInterest(ownerId, raceInterestId),
      requestConversationForInterest(workerIds[1]!, raceInterestId),
    ]);
    assert.equal(parallelRequests.filter((result) => result.ok && result.created).length, 1, "duas solicitações concorrentes criam uma conversa");
    assert.equal(parallelRequests.filter((result) => result.ok && !result.created).length, 1, "a tentativa concorrente retorna o mesmo registro");
    const raceConversationId = parallelRequests.find((result) => result.ok)?.conversationId;
    assert.ok(raceConversationId);
    const raceRequestEvents = await db.select().from(conversationEvents).where(eq(conversationEvents.conversationId, raceConversationId));
    assert.equal(raceRequestEvents.length, 1, "a corrida de solicitação deixa um evento único");
    const [raceConversation] = await db.select({ requestedByUserId: conversations.requestedByUserId }).from(conversations)
      .where(eq(conversations.id, raceConversationId)).limit(1);
    assert.ok(raceConversation);
    const responseCookie = raceConversation.requestedByUserId === ownerId ? secondWorkerCookie : ownerCookie;
    const raceUrl = url(`/conversas/${raceConversationId}`);
    const responsePage = await fetch(raceUrl, { headers: { cookie: responseCookie } });
    assert.equal(responsePage.status, 200, "a contraparte abre a solicitação concorrente");
    const responseHtml = await responsePage.text();
    const raceAcceptForm = actionFormFromHtml(responseHtml, raceConversationId, "Aceitar conversa");
    const raceRefuseForm = actionFormFromHtml(responseHtml, raceConversationId, "Recusar");
    const responseRace = await Promise.all([
      submitAction(raceUrl, raceAcceptForm, responseCookie, origin),
      submitAction(raceUrl, raceRefuseForm, responseCookie, origin),
    ]);
    assert.ok(responseRace.every((response) => response.status === 303), "ações concorrentes respondem sem erro HTTP do servidor");
    const responseLocations = responseRace.map((response) => new URL(response.headers.get("location")!, origin));
    assert.equal(responseLocations.filter((location) => location.searchParams.get("erro") === "transicao").length, 1, "aceite e recusa concorrentes têm um vencedor e uma rejeição clara por HTTP");
    assert.equal(responseLocations.filter((location) => location.searchParams.has("aceitar") || location.searchParams.has("recusar")).length, 1);
    const raceEvents = await db.select().from(conversationEvents).where(eq(conversationEvents.conversationId, raceConversationId));
    assert.equal(raceEvents.length, 2, "a corrida deixa somente solicitação e uma resposta auditáveis");
    assert.equal(raceEvents.filter((event) => event.type === "aceita" || event.type === "recusada").length, 1);

    await withdrawInterestForUser(workerIds[1]!, vacancyA);
    const withdrawnRequest = await requestConversationForInterest(ownerId, raceInterestId);
    assert.equal(withdrawnRequest.ok, false, "candidatura retirada não inicia uma conversa nova");

    console.log("Conversas e chat verificados com PostgreSQL local, HTTP da aplicação e serviços de domínio: estados e concorrência, envio só após aceite, bloqueio/limites, texto escapado, paginação por cursor, inbox privada e preservação de candidatura/compromisso.");
  } finally {
    const interestRows = createdVacancyIds.length
      ? await db.select({ id: vacancyInterests.id }).from(vacancyInterests).where(inArray(vacancyInterests.vacancyId, createdVacancyIds))
      : [];
    const interestIds = interestRows.map((row) => row.id);
    const conversationRows = interestIds.length
      ? await db.select({ id: conversations.id }).from(conversations).where(inArray(conversations.interestId, interestIds))
      : [];
    const conversationIds = conversationRows.map((row) => row.id);
    const commitmentRows = interestIds.length
      ? await db.select({ id: commitments.id }).from(commitments).where(inArray(commitments.interestId, interestIds))
      : [];
    const commitmentIds = commitmentRows.map((row) => row.id);
    if (conversationIds.length) await db.delete(conversationEvents).where(inArray(conversationEvents.conversationId, conversationIds));
    if (conversationIds.length) await db.delete(conversations).where(inArray(conversations.id, conversationIds));
    if (commitmentIds.length) await db.delete(commitmentEvents).where(inArray(commitmentEvents.commitmentId, commitmentIds));
    if (commitmentIds.length) await db.delete(commitments).where(inArray(commitments.id, commitmentIds));
    if (createdVacancyIds.length) {
      await db.delete(vacancyInterests).where(inArray(vacancyInterests.vacancyId, createdVacancyIds));
      await db.delete(vacancies).where(inArray(vacancies.id, createdVacancyIds));
    }
    await db.delete(sessions).where(inArray(sessions.sessionToken, sessionTokens));
    await db.delete(availabilityWindows).where(inArray(availabilityWindows.userId, userIds));
    await db.delete(workerFunctions).where(inArray(workerFunctions.userId, userIds));
    await db.delete(establishments).where(eq(establishments.userId, ownerId));
    await db.delete(profiles).where(inArray(profiles.userId, userIds));
    await db.delete(users).where(inArray(users.id, userIds));
    await sql.end();
  }
}

verify().then(() => process.exit(0)).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Falha na verificação de conversas.");
  process.exit(1);
});
