import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { loadEnvFile } from "node:process";
import { and, eq, inArray } from "drizzle-orm";
import { connect } from "../src/db/client";
import {
  availabilityWindows,
  commitmentEvents,
  commitments,
  establishments,
  functionCatalog,
  profiles,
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
  const next = new Date(Date.UTC(year ?? 2026, (month ?? 1) - 1, (day ?? 1) + days, 12));
  return next.toISOString().slice(0, 10);
}

function visibleText(html: string) {
  return html.replace(/<!--[^]*?-->/g, " ").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
}

function decodeHtml(value: string) {
  return value.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}

function actionFormFromHtml(html: string, expectedValue: string, expectedField: "interestId" | "commitmentId" | "vacancyId") {
  const candidateForm = [...html.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/g)]
    .map((match) => match[0])
    .find((form) => form.includes(`value="${expectedValue}"`) && form.includes(`name="${expectedField}"`));
  assert.ok(candidateForm, `formulário server action deve conter o identificador ${expectedValue}`);
  const data = new FormData();
  for (const match of candidateForm.matchAll(/<input[^>]*type="hidden"[^>]*>/g)) {
    const tag = match[0];
    const name = tag.match(/\bname="([^"]*)"/)?.[1];
    const value = tag.match(/\bvalue="([^"]*)"/)?.[1] ?? "";
    if (name) data.append(decodeHtml(name), decodeHtml(value));
  }
  assert.ok([...data.keys()].some((name) => name.startsWith("$ACTION_")), "o formulário deve incluir os metadados da server action");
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

async function verify() {
  const isolatedDatabase = process.env.COMMITMENT_QA_DATABASE_URL;
  if (!isolatedDatabase) {
    if (process.env.DATABASE_URL) throw new Error("Execute sem DATABASE_URL herdada; o script lê somente .env.local.");
    loadEnvFile(".env.local");
  }
  if (isolatedDatabase) process.env.DATABASE_URL = isolatedDatabase;
  const databaseUrl = new URL(process.env.DATABASE_URL ?? "");
  const isolatedTarget = databaseUrl.port === "55439" && databaseUrl.pathname === "/freelimeira_domain_qa" && databaseUrl.username === "domain_qa";
  if (databaseUrl.hostname !== "127.0.0.1" || (isolatedDatabase ? !isolatedTarget : databaseUrl.pathname !== "/novomec_demo")) {
    throw new Error("Esta verificação requer exclusivamente o PostgreSQL fictício local novomec_demo.");
  }
  const origin = new URL(process.env.VERIFY_ORIGIN ?? "http://127.0.0.1:3000");
  if (origin.protocol !== "http:" || origin.hostname !== "127.0.0.1") throw new Error("A prévia de teste deve usar somente loopback HTTP.");
  if (isolatedDatabase && origin.port !== "3187") throw new Error("A verificação isolada exige a porta de QA 3187.");
  const routeUrl = (path: string) => new URL(path, origin).toString();
  Reflect.set(process.env, "NODE_ENV", "development");
  Reflect.set(process.env, "DEMO_MODE", isolatedDatabase ? "false" : "true");

  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const ownerId = `verify-commitment-hirer-${randomUUID()}`;
  const otherOwnerId = `verify-commitment-other-${randomUUID()}`;
  const workerIds = [randomUUID(), randomUUID()].map((id) => `verify-commitment-worker-${id}`);
  const userIds = [ownerId, otherOwnerId, ...workerIds];
  const sessionTokens = Array.from({ length: 4 }, () => randomBytes(32).toString("hex"));
  const residentialMarker = `RESIDENCIAL-PRIVADO-${suffix}`;
  const { db, sql } = connect(databaseUrl.href);
  const createdVacancyIds: string[] = [];

  try {
    const [garcom] = await db.select({ slug: functionCatalog.slug }).from(functionCatalog)
      .where(and(eq(functionCatalog.slug, "garcom"), eq(functionCatalog.active, true))).limit(1);
    assert.ok(garcom, "catálogo deve oferecer Garçom ativo");

    const now = new Date();
    const workDate = localDatePlus(5);
    const closesOn = localDatePlus(4);
    await db.insert(users).values([
      { id: ownerId, name: `Contratante QA ${suffix}`, email: `hirer-${suffix}@example.invalid`, hirer: true, demo: !isolatedDatabase },
      { id: otherOwnerId, name: `Outro contratante QA ${suffix}`, email: `other-${suffix}@example.invalid`, hirer: true, demo: !isolatedDatabase },
      ...workerIds.map((id, index) => ({ id, name: `Profissional QA ${index + 1} ${suffix}`, email: `worker-${suffix}-${index}@example.invalid`, worker: true, demo: !isolatedDatabase })),
    ]);
    await db.insert(profiles).values([
      { userId: ownerId, displayName: `Contratante QA ${suffix}`, city: "Limeira", neighborhood: "Centro", street: `${residentialMarker} da pessoa titular`, streetNumber: "999" },
      { userId: otherOwnerId, displayName: `Outro contratante QA ${suffix}`, city: "Limeira", neighborhood: "Centro" },
      ...workerIds.map((id, index) => ({
        userId: id,
        displayName: `Profissional QA ${index + 1} ${suffix}`,
        city: "Limeira",
        neighborhood: index ? "Vila QA" : "Centro",
        street: `${residentialMarker} da pessoa profissional ${index + 1}`,
        streetNumber: "998",
      })),
    ]);
    await db.insert(establishments).values({
      userId: ownerId,
      name: `Bistrô fictício QA ${suffix}`,
      city: "Limeira",
      neighborhood: "Centro",
      street: "Avenida Comercial Fictícia",
      streetNumber: "101",
      state: "SP",
    });
    await db.insert(workerFunctions).values(workerIds.map((userId, index) => ({
      userId,
      functionSlug: garcom.slug,
      level: index ? "intermediario" as const : "experiente" as const,
      active: true,
    })));
    await db.insert(availabilityWindows).values(workerIds.map((userId) => ({ userId, weekday: 5, startsAt: "18:00", endsAt: "23:00" })));
    await db.insert(sessions).values([
      { sessionToken: sessionTokens[0], userId: ownerId, expires: new Date(now.getTime() + 60 * 60_000) },
      { sessionToken: sessionTokens[1], userId: otherOwnerId, expires: new Date(now.getTime() + 60 * 60_000) },
      { sessionToken: sessionTokens[2], userId: workerIds[0]!, expires: new Date(now.getTime() + 60 * 60_000) },
      { sessionToken: sessionTokens[3], userId: workerIds[1]!, expires: new Date(now.getTime() + 60 * 60_000) },
    ]);

    const { createVacancyForUser, expressInterestForUser, interestStatusForUser } = await import("../src/server/vacancies");
    const draft = {
      title: `Vaga fictícia QA ${suffix}`,
      type: "diaria",
      functionSlug: garcom.slug,
      description: `Turno fictício de verificação do compromisso ${suffix}.`,
      workDate,
      startsAt: "18:00",
      endsAt: "23:00",
      endsNextDay: false,
      amount: "180,00",
      closesOn,
      publishWorkplaceAddress: true,
    };
    const cookie = (token: string) => `authjs.session-token=${token}`;
    const ownerCookie = cookie(sessionTokens[0]!);
    const otherOwnerCookie = cookie(sessionTokens[1]!);
    const workerCookies = [cookie(sessionTokens[2]!), cookie(sessionTokens[3]!)];
    let created;
    if (isolatedDatabase) {
      const onboarding = await fetch(routeUrl("/conta/perfil"), { headers: { cookie: workerCookies[0]! } });
      assert.equal(onboarding.status, 200);
      assert.match(await onboarding.text(), /Complete seu perfil[\s\S]*Cumim/);
      const formUrl = routeUrl("/vagas/nova");
      const form = await fetch(formUrl, { headers: { cookie: ownerCookie } });
      assert.equal(form.status, 200);
      const html = await form.text();
      const action = html.match(/name="(\$ACTION_(?:REF|ID)_[^"]+)"/)?.[1];
      assert.ok(action, "formulário novo contém uma Server Action");
      const data = new FormData();
      for (const [tag, name] of html.matchAll(/<input[^>]*name="(\$ACTION_[^"]+)"[^>]*>/g)) {
        data.append(name!, decodeHtml(tag.match(/\bvalue="([^"]*)"/)?.[1] ?? ""));
      }
      assert.ok(data.has(action));
      for (const [key, value] of Object.entries(draft)) {
        if (typeof value === "string") data.set(key, value);
        if (value === true) data.set(key, "on");
      }
      const workerPublish = await submitAction(formUrl, data, workerCookies[0]!, origin);
      assert.ok([200, 307].includes(workerPublish.status));
      if (workerPublish.status === 307) assert.equal(workerPublish.headers.get("location"), "/conta/perfil");
      else assert.ok((await workerPublish.text()).includes("A publicação de vagas exige uma conta no modo Quero contratar."));
      assert.equal((await db.select({ id: vacancies.id }).from(vacancies).where(eq(vacancies.title, draft.title))).length, 0);
      const published = await submitAction(formUrl, data, ownerCookie, origin);
      assert.equal(published.status, 303, "publicação pela Server Action");
      assert.equal(published.headers.get("location"), "/vagas?publicada=1");
      const [publication] = await db.select({ id: vacancies.id }).from(vacancies)
        .where(and(eq(vacancies.title, draft.title), eq(vacancies.ownerUserId, ownerId)));
      assert.ok(publication, "publicação HTTP gravada");
      created = { ok: true as const, id: publication.id };
    } else {
      created = await createVacancyForUser(ownerId, draft);
    }
    assert.equal(created.ok, true, "contratante fictício deve publicar a vaga válida");
    if (!created.ok) return;
    createdVacancyIds.push(created.id);

    if (isolatedDatabase) {
      const listing = await fetch(routeUrl("/vagas?function=garcom"), { redirect: "manual" });
      assert.equal(listing.status, 200);
      assert.ok((await listing.text()).includes(draft.title));
      const detailUrl = routeUrl(`/vagas/${created.id}`);
      const detail = await fetch(detailUrl, { headers: { cookie: workerCookies[0]! } });
      assert.equal(detail.status, 200);
      const data = actionFormFromHtml(await detail.text(), created.id, "vacancyId");
      const hirerInterest = await submitAction(detailUrl, data, otherOwnerCookie, origin);
      assert.equal(hirerInterest.status, 303);
      assert.match(hirerInterest.headers.get("location") ?? "", /\?erro=interesse$/);
      assert.equal(await interestStatusForUser(otherOwnerId, created.id), null);
      const interest = await submitAction(detailUrl, data, workerCookies[0]!, origin);
      assert.equal(interest.status, 303, "interesse pela Server Action");
      assert.equal(await interestStatusForUser(workerIds[0]!, created.id), "ativo");
    }
    const activeCandidates = await Promise.all((isolatedDatabase ? workerIds.slice(1) : workerIds).map((id) => expressInterestForUser(id, created.id)));
    assert.ok(activeCandidates.every((result) => result.ok), "os dois perfis compatíveis devem demonstrar interesse");
    const [firstInterest] = await db.select({ id: vacancyInterests.id }).from(vacancyInterests)
      .where(and(eq(vacancyInterests.vacancyId, created.id), eq(vacancyInterests.workerUserId, workerIds[0]!))).limit(1);
    const [secondInterest] = await db.select({ id: vacancyInterests.id }).from(vacancyInterests)
      .where(and(eq(vacancyInterests.vacancyId, created.id), eq(vacancyInterests.workerUserId, workerIds[1]!))).limit(1);
    assert.ok(firstInterest && secondInterest);

    const candidateUrl = routeUrl(`/vagas/minhas/${created.id}/candidaturas`);
    const ownerResponse = await fetch(candidateUrl, { headers: { cookie: ownerCookie } });
    assert.equal(ownerResponse.status, 200, "titular contratante abre as candidaturas da própria vaga");
    const candidateHtml = await ownerResponse.text();
    assert.ok(visibleText(candidateHtml).includes(`Profissional QA 1 ${suffix}`));
    assert.ok(visibleText(candidateHtml).includes("Selecionar e enviar para aceite"));
    assert.equal(candidateHtml.includes(residentialMarker), false, "a página de candidaturas nunca recebe endereço residencial");
    const workerDenied = await fetch(candidateUrl, { headers: { cookie: workerCookies[0]! }, redirect: "manual" });
    assert.ok([307, 308].includes(workerDenied.status), "o modo trabalhador não pode gerenciar candidaturas recebidas");
    const visitorDenied = await fetch(candidateUrl, { redirect: "manual" });
    assert.ok([307, 308].includes(visitorDenied.status), "visitante precisa autenticar para ver candidaturas");

    const { selectCandidateForOwner, acceptCommitmentForWorker, cancelCommitmentByParticipant, listActiveCandidatesForOwner, listCommitmentsForParticipant } = await import("../src/server/commitments");
    assert.equal(await listActiveCandidatesForOwner(workerIds[0]!, created.id), null, "o trabalhador não lê a lista privada de candidaturas do contratante");
    assert.equal((await selectCandidateForOwner(otherOwnerId, created.id, firstInterest!.id)).ok, false, "outro contratante não seleciona candidatura alheia");
    const candidateList = await listActiveCandidatesForOwner(ownerId, created.id);
    assert.equal(candidateList?.candidates.length, 2, "o titular vê somente interesses ativos compatíveis");

    const selectionForm = actionFormFromHtml(candidateHtml, firstInterest!.id, "interestId");
    const selectedResponse = await submitAction(candidateUrl, selectionForm, ownerCookie, origin);
    assert.equal(selectedResponse.status, 303, "a ação real do formulário de seleção deve concluir sem exceção de servidor");
    assert.equal(selectedResponse.headers.get("location"), "/compromissos?selecionado=1");
    const [commitment] = await db.select().from(commitments).where(eq(commitments.vacancyId, created.id)).limit(1);
    assert.ok(commitment, "seleção deve criar um único compromisso pendente");
    const winnerIndex = workerIds.indexOf(commitment.workerUserId);
    assert.equal(winnerIndex, 0, "o formulário deve selecionar a candidatura identificada pelo seu id");
    assert.equal(commitment.status, "aguardando_aceite");
    assert.equal(commitment.workDate, workDate);
    assert.equal(commitment.startsAt, "18:00:00");
    assert.equal(commitment.endsAt, "23:00:00");
    assert.equal(commitment.functionName, "Garçom");
    assert.equal(commitment.amountCents, 18_000);
    assert.ok(commitment.workplaceLabel.includes("Avenida Comercial Fictícia, 101"), "compromisso usa apenas o endereço comercial autorizado");
    assert.equal(commitment.workplaceLabel.includes(residentialMarker), false, "compromisso nunca captura endereço residencial do perfil");
    assert.equal((await interestStatusForUser(commitment.workerUserId, created.id)), "selecionado");
    const [vacancyAfterSelection] = await db.select().from(vacancies).where(eq(vacancies.id, created.id)).limit(1);
    assert.equal(vacancyAfterSelection?.status, "fechada_com_alguem", "seleção fecha novas candidaturas de forma atômica");
    assert.equal((await selectCandidateForOwner(ownerId, created.id, secondInterest!.id)).ok, false, "não é possível selecionar outra candidatura após fechar a vaga");

    await db.update(vacancies).set({ amountCents: 99_000, endsAt: "22:00" }).where(eq(vacancies.id, created.id));
    const [frozenTerms] = await db.select().from(commitments).where(eq(commitments.id, commitment.id)).limit(1);
    assert.equal(frozenTerms?.amountCents, 18_000, "alterações posteriores na vaga não modificam os termos congelados");
    assert.equal(frozenTerms?.endsAt, "23:00:00");

    const wrongWorker = workerIds.find((id) => id !== commitment.workerUserId)!;
    const wrongAcceptance = await acceptCommitmentForWorker(wrongWorker, commitment.id);
    assert.equal(wrongAcceptance.ok, false, "somente a pessoa selecionada pode aceitar");
    const ownerAcceptance = await acceptCommitmentForWorker(ownerId, commitment.id);
    assert.equal(ownerAcceptance.ok, false, "contratante não pode aceitar pelo profissional");

    const pendingPage = await fetch(routeUrl("/compromissos"), { headers: { cookie: ownerCookie } });
    assert.equal(pendingPage.status, 200, "contratante participante abre o compromisso pendente");
    const pendingHtml = await pendingPage.text();
    const pendingText = visibleText(pendingHtml);
    assert.ok(pendingText.includes("Aguardando aceite do profissional"));
    assert.ok(pendingText.includes("Avenida Comercial Fictícia, 101"));
    assert.equal(pendingHtml.includes(residentialMarker), false, "a tela de compromisso não expõe endereço residencial");
    const winningCookie = workerCookies[winnerIndex]!;
    const workerPending = await fetch(routeUrl("/compromissos"), { headers: { cookie: winningCookie } });
    assert.equal(workerPending.status, 200, "a pessoa selecionada consegue abrir a própria proposta");
    const workerPendingHtml = await workerPending.text();
    assert.ok(visibleText(workerPendingHtml).includes("Aceitar o combinado"), "a proposta pendente tem ação explícita de aceite");

    const acceptForm = actionFormFromHtml(workerPendingHtml, commitment.id, "commitmentId");
    const acceptedResponse = await submitAction(routeUrl("/compromissos"), acceptForm, winningCookie, origin);
    assert.equal(acceptedResponse.status, 303, "a ação real do formulário de aceite deve concluir sem exceção de servidor");
    assert.equal(acceptedResponse.headers.get("location"), "/compromissos?aceito=1");
    const duplicateAcceptance = await acceptCommitmentForWorker(commitment.workerUserId, commitment.id);
    assert.equal(duplicateAcceptance.ok, false, "um aceite não pode ser registrado duas vezes");
    const [confirmed] = await db.select().from(commitments).where(eq(commitments.id, commitment.id)).limit(1);
    assert.equal(confirmed?.status, "confirmado");
    assert.ok(confirmed?.confirmedAt instanceof Date, "confirmação grava o instante do aceite");
    const events = await db.select().from(commitmentEvents).where(eq(commitmentEvents.commitmentId, commitment.id));
    assert.deepEqual(new Set(events.map((event) => event.type)), new Set(["selecionado_pelo_contratante", "aceito_pelo_profissional"]));
    assert.equal(events.length, 2, "trilha auditável contém seleção e aceite únicos");
    assert.equal((await listCommitmentsForParticipant(ownerId)).length, 1);
    assert.equal((await listCommitmentsForParticipant(commitment.workerUserId)).length, 1);
    assert.equal((await listCommitmentsForParticipant(wrongWorker)).length, 0, "a outra candidatura não vê o compromisso" );
    const confirmedPage = await fetch(routeUrl("/compromissos"), { headers: { cookie: winningCookie } });
    const confirmedHtml = await confirmedPage.text();
    assert.ok(visibleText(confirmedHtml).includes("Confirmado pelos dois lados"));
    assert.ok(visibleText(confirmedHtml).includes("Cancelar antes do início"), "qualquer participante pode cancelar uma confirmação futura");
    const workerCancelForm = actionFormFromHtml(confirmedHtml, commitment.id, "commitmentId");
    const workerCancelledResponse = await submitAction(routeUrl("/compromissos"), workerCancelForm, winningCookie, origin);
    assert.equal(workerCancelledResponse.status, 303, "a Server Action do profissional deve cancelar um compromisso confirmado antes do início");
    assert.equal(workerCancelledResponse.headers.get("location"), "/compromissos?cancelado=1");
    const [workerCancelled] = await db.select().from(commitments).where(eq(commitments.id, commitment.id)).limit(1);
    assert.equal(workerCancelled?.status, "cancelado_antes_inicio");
    const workerCancelEvents = await db.select().from(commitmentEvents).where(eq(commitmentEvents.commitmentId, commitment.id));
    assert.equal(workerCancelEvents.filter((event) => event.type === "cancelado_pelo_profissional").length, 1);
    const ownerAfterWorkerCancellation = await fetch(routeUrl("/compromissos"), { headers: { cookie: ownerCookie } });
    const ownerAfterWorkerText = visibleText(await ownerAfterWorkerCancellation.text());
    assert.ok(ownerAfterWorkerText.includes("Cancelado antes do início"));
    assert.ok(ownerAfterWorkerText.includes("O profissional registrou o cancelamento antes do início"));
    assert.ok(ownerAfterWorkerText.includes("Não gera reputação nesta etapa"));
    assert.ok(visibleText(await (await fetch(routeUrl("/vagas/minhas"), { headers: { cookie: ownerCookie } })).text()).includes("Compromisso cancelado antes do início"));
    const workerInterestsAfterWorkerCancellation = visibleText(await (await fetch(routeUrl("/vagas/interesses"), { headers: { cookie: winningCookie } })).text());
    assert.ok(workerInterestsAfterWorkerCancellation.includes("Compromisso cancelado antes do início"));
    assert.ok(workerInterestsAfterWorkerCancellation.includes("Ver histórico do compromisso"));

    const pendingCancelVacancy = await createVacancyForUser(ownerId, { ...draft, title: `Vaga cancelamento pendente QA ${suffix}` });
    assert.equal(pendingCancelVacancy.ok, true);
    if (!pendingCancelVacancy.ok) return;
    createdVacancyIds.push(pendingCancelVacancy.id);
    assert.equal((await expressInterestForUser(workerIds[0]!, pendingCancelVacancy.id)).ok, true);
    const [pendingCancelInterest] = await db.select({ id: vacancyInterests.id }).from(vacancyInterests)
      .where(and(eq(vacancyInterests.vacancyId, pendingCancelVacancy.id), eq(vacancyInterests.workerUserId, workerIds[0]!))).limit(1);
    assert.ok(pendingCancelInterest);
    const pendingSelection = await selectCandidateForOwner(ownerId, pendingCancelVacancy.id, pendingCancelInterest.id);
    assert.equal(pendingSelection.ok, true);
    if (!pendingSelection.ok) return;
    const [pendingCancelCommitment] = await db.select().from(commitments).where(eq(commitments.id, pendingSelection.commitmentId)).limit(1);
    assert.ok(pendingCancelCommitment);
    const startInstant = new Date(`${pendingCancelCommitment.workDate}T${pendingCancelCommitment.startsAt.slice(0, 5)}:00-03:00`);
    const lateCancellation = await cancelCommitmentByParticipant(ownerId, pendingCancelCommitment.id, startInstant);
    assert.equal(lateCancellation.ok, false, "o servidor rejeita cancelamento no início do trabalho");
    const [stillPending] = await db.select().from(commitments).where(eq(commitments.id, pendingCancelCommitment.id)).limit(1);
    assert.equal(stillPending?.status, "aguardando_aceite", "uma tentativa posterior ao início não altera estado nem histórico");

    const ownerPendingPage = await fetch(routeUrl("/compromissos"), { headers: { cookie: ownerCookie } });
    const ownerPendingHtml = await ownerPendingPage.text();
    assert.ok(visibleText(ownerPendingHtml).toLowerCase().includes("não reabre a vaga"));
    const ownerCancelForm = actionFormFromHtml(ownerPendingHtml, pendingCancelCommitment.id, "commitmentId");
    const thirdPartyResponse = await submitAction(routeUrl("/compromissos"), ownerCancelForm, otherOwnerCookie, origin);
    assert.equal(thirdPartyResponse.status, 303);
    assert.equal(thirdPartyResponse.headers.get("location"), "/compromissos?erro=cancelamento", "terceiro recebe falha recuperável");
    const [afterThirdParty] = await db.select().from(commitments).where(eq(commitments.id, pendingCancelCommitment.id)).limit(1);
    assert.equal(afterThirdParty?.status, "aguardando_aceite", "terceiro não altera o compromisso");

    const ownerCancelledResponse = await submitAction(routeUrl("/compromissos"), ownerCancelForm, ownerCookie, origin);
    assert.equal(ownerCancelledResponse.status, 303, "a Server Action do contratante cancela uma proposta pendente antes do início");
    assert.equal(ownerCancelledResponse.headers.get("location"), "/compromissos?cancelado=1");
    const [ownerCancelled] = await db.select().from(commitments).where(eq(commitments.id, pendingCancelCommitment.id)).limit(1);
    assert.equal(ownerCancelled?.status, "cancelado_antes_inicio");
    const [closedAfterCancellation] = await db.select({ status: vacancies.status }).from(vacancies).where(eq(vacancies.id, pendingCancelVacancy.id)).limit(1);
    assert.equal(closedAfterCancellation?.status, "fechada_com_alguem", "cancelar não reabre nem volta a vaga para busca");
    const ownerDuplicateCancellation = await cancelCommitmentByParticipant(ownerId, pendingCancelCommitment.id);
    const workerDuplicateCancellation = await cancelCommitmentByParticipant(workerIds[0]!, pendingCancelCommitment.id);
    assert.equal(ownerDuplicateCancellation.ok, false);
    assert.equal(workerDuplicateCancellation.ok, false, "o segundo participante não duplica ou sobrescreve um cancelamento já registrado");
    const workerAfterOwnerCancellation = await fetch(routeUrl("/compromissos"), { headers: { cookie: workerCookies[0]! } });
    const workerAfterOwnerText = visibleText(await workerAfterOwnerCancellation.text());
    assert.ok(workerAfterOwnerText.includes("O contratante registrou o cancelamento antes do início"));
    assert.equal(workerAfterOwnerText.includes("Cancelar antes do início"), false, "compromisso cancelado não oferece nova ação");
    assert.ok(visibleText(await (await fetch(routeUrl("/vagas/minhas"), { headers: { cookie: ownerCookie } })).text()).includes("Compromisso cancelado antes do início"));
    const workerInterestsAfterOwnerCancellation = visibleText(await (await fetch(routeUrl("/vagas/interesses"), { headers: { cookie: workerCookies[0]! } })).text());
    assert.ok(workerInterestsAfterOwnerCancellation.includes("Compromisso cancelado antes do início"));
    assert.ok(workerInterestsAfterOwnerCancellation.includes("Ver histórico do compromisso"));

    const conflictVacancy = await createVacancyForUser(ownerId, { ...draft, title: `Vaga conflito cancelamento QA ${suffix}` });
    assert.equal(conflictVacancy.ok, true);
    if (!conflictVacancy.ok) return;
    createdVacancyIds.push(conflictVacancy.id);
    assert.equal((await expressInterestForUser(workerIds[1]!, conflictVacancy.id)).ok, true);
    const [conflictInterest] = await db.select({ id: vacancyInterests.id }).from(vacancyInterests)
      .where(and(eq(vacancyInterests.vacancyId, conflictVacancy.id), eq(vacancyInterests.workerUserId, workerIds[1]!))).limit(1);
    assert.ok(conflictInterest);
    const conflictSelection = await selectCandidateForOwner(ownerId, conflictVacancy.id, conflictInterest.id);
    assert.equal(conflictSelection.ok, true);
    if (!conflictSelection.ok) return;
    const conflictingCancellation = await Promise.all([
      cancelCommitmentByParticipant(ownerId, conflictSelection.commitmentId),
      cancelCommitmentByParticipant(workerIds[1]!, conflictSelection.commitmentId),
    ]);
    assert.equal(conflictingCancellation.filter((result) => result.ok).length, 1, "cancelamentos simultâneos dos dois lados produzem um único vencedor");
    assert.equal(conflictingCancellation.filter((result) => !result.ok).length, 1);
    const conflictEvents = await db.select().from(commitmentEvents).where(eq(commitmentEvents.commitmentId, conflictSelection.commitmentId));
    assert.equal(conflictEvents.filter((event) => event.type === "cancelado_pelo_contratante" || event.type === "cancelado_pelo_profissional").length, 1);

    const raceVacancy = await createVacancyForUser(ownerId, { ...draft, title: `Vaga concorrente QA ${suffix}` });
    assert.equal(raceVacancy.ok, true);
    if (!raceVacancy.ok) return;
    createdVacancyIds.push(raceVacancy.id);
    await Promise.all(workerIds.map((id) => expressInterestForUser(id, raceVacancy.id)));
    const raceInterests = await db.select({ id: vacancyInterests.id, workerUserId: vacancyInterests.workerUserId }).from(vacancyInterests)
      .where(eq(vacancyInterests.vacancyId, raceVacancy.id));
    const raceChoices = await Promise.all(raceInterests.map((interest) => selectCandidateForOwner(ownerId, raceVacancy.id, interest.id)));
    assert.equal(raceChoices.filter((choice) => choice.ok).length, 1, "seleções simultâneas devem produzir exatamente um compromisso");
    assert.equal(raceChoices.filter((choice) => !choice.ok).length, 1, "a disputa perdedora deve receber rejeição transacional");

    console.log("Compromisso local fictício: seleção/aceite, cancelamento pré-início pelos dois lados, guarda de horário, bloqueio de terceiros, duplicatas/conflito concorrente, vaga sem reabertura, privacidade e eventos auditáveis verificados.");
  } finally {
    const commitmentRows = createdVacancyIds.length
      ? await db.select({ id: commitments.id }).from(commitments).where(inArray(commitments.vacancyId, createdVacancyIds))
      : [];
    const commitmentIds = commitmentRows.map((row) => row.id);
    if (commitmentIds.length) await db.delete(commitmentEvents).where(inArray(commitmentEvents.commitmentId, commitmentIds));
    if (createdVacancyIds.length) {
      await db.delete(commitments).where(inArray(commitments.vacancyId, createdVacancyIds));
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
  console.error(error instanceof Error ? error.message : "Falha na verificação de compromissos.");
  process.exit(1);
});
