import { and, asc, countDistinct, desc, eq, gt, inArray, or } from "drizzle-orm";
import { database } from "@/db/client";
import {
  commitmentEvents,
  commitments,
  conversations,
  functionCatalog,
  profiles,
  users,
  vacancies,
  vacancyInterests,
  workerFunctions,
} from "@/db/schema";
import { commitmentAcceptanceBlockReason, commitmentCancellationBlockReason, selectionBlockReason, snapshotCommitmentTerms } from "@/domain/commitment-rules";
import { profileAccountAllowed } from "@/server/profile";
import { insertNotificationWithPush } from "@/server/push-outbox";
import { trustSummaries } from "@/server/trust";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function validId(value: string) {
  return UUID.test(value);
}

/**
 * Regras de uma candidatura que o contratante pode revisar: interesse ativo de
 * conta ainda no modo trabalho, com a função da vaga ativa no perfil e no
 * catálogo. A lista de candidaturas e a contagem do Início usam as mesmas regras.
 */
function reviewableCandidateClauses(vacancyFunctionSlug: string | typeof vacancies.functionSlug) {
  const clauses = [
    eq(vacancyInterests.status, "ativo"),
    eq(users.worker, true),
    eq(workerFunctions.functionSlug, vacancyFunctionSlug),
    eq(workerFunctions.active, true),
    eq(functionCatalog.active, true),
  ];
  if (!profileAccountAllowed(true)) clauses.push(eq(users.demo, false));
  return clauses;
}

/** Candidaturas revisáveis em vagas abertas e no prazo do contratante, contadas como na lista. */
export async function countReviewableCandidatesForOwner(userId: string, now = new Date()) {
  const [row] = await database().select({ value: countDistinct(vacancyInterests.id) })
    .from(vacancyInterests)
    .innerJoin(vacancies, eq(vacancies.id, vacancyInterests.vacancyId))
    .innerJoin(users, eq(users.id, vacancyInterests.workerUserId))
    .innerJoin(profiles, eq(profiles.userId, users.id))
    .innerJoin(workerFunctions, eq(workerFunctions.userId, users.id))
    .innerJoin(functionCatalog, eq(functionCatalog.slug, workerFunctions.functionSlug))
    .where(and(
      eq(vacancies.ownerUserId, userId),
      eq(vacancies.status, "aberta"),
      gt(vacancies.closesAt, now),
      ...reviewableCandidateClauses(vacancies.functionSlug),
    ));
  return Number(row?.value ?? 0);
}

export async function listActiveCandidatesForOwner(userId: string, vacancyId: string) {
  if (!validId(vacancyId)) return null;
  const db = database();
  const [owner] = await db.select({ hirer: users.hirer, demo: users.demo }).from(users).where(eq(users.id, userId)).limit(1);
  if (!owner?.hirer || !profileAccountAllowed(owner.demo)) return null;

  const [vacancy] = await db.select({
    id: vacancies.id,
    ownerUserId: vacancies.ownerUserId,
    status: vacancies.status,
    capacity: vacancies.capacity,
    closesAt: vacancies.closesAt,
    title: vacancies.title,
    functionSlug: vacancies.functionSlug,
    functionName: functionCatalog.name,
    workDate: vacancies.workDate,
    startsAt: vacancies.startsAt,
    endsAt: vacancies.endsAt,
    endsNextDay: vacancies.endsNextDay,
    amountCents: vacancies.amountCents,
    type: vacancies.type,
  }).from(vacancies)
    .innerJoin(functionCatalog, eq(functionCatalog.slug, vacancies.functionSlug))
    .where(and(eq(vacancies.id, vacancyId), eq(vacancies.ownerUserId, userId)))
    .limit(1);
  if (!vacancy) return null;

  const candidateClauses = [
    eq(vacancyInterests.vacancyId, vacancyId),
    ...reviewableCandidateClauses(vacancy.functionSlug),
  ];
  const candidates = await db.select({
    interestId: vacancyInterests.id,
    conversationId: conversations.id,
    conversationStatus: conversations.status,
    interestedAt: vacancyInterests.createdAt,
    userId: users.id,
    demo: users.demo,
    displayName: profiles.displayName,
    city: profiles.city,
    neighborhood: profiles.neighborhood,
    functionName: functionCatalog.name,
    experienceLevel: workerFunctions.level,
  }).from(vacancyInterests)
    .innerJoin(users, eq(users.id, vacancyInterests.workerUserId))
    .innerJoin(profiles, eq(profiles.userId, users.id))
    .innerJoin(workerFunctions, eq(workerFunctions.userId, users.id))
    .innerJoin(functionCatalog, eq(functionCatalog.slug, workerFunctions.functionSlug))
    .leftJoin(conversations, eq(conversations.interestId, vacancyInterests.id))
    .where(and(...candidateClauses))
    .orderBy(asc(vacancyInterests.createdAt), asc(profiles.displayName));
  const visible = candidates.filter((candidate) => profileAccountAllowed(candidate.demo));
  const trust = await trustSummaries(visible.map((candidate) => candidate.userId));
  return { vacancy, candidates: visible.map((candidate) => ({ ...candidate, trustCounts: trust.get(candidate.userId)?.worker ?? null })) };
}

export async function selectCandidateForOwner(userId: string, vacancyId: string, interestId: string, now = new Date()) {
  if (!validId(vacancyId) || !validId(interestId)) return { ok: false as const, reason: "Vaga ou candidatura inválida." };
  const db = database();
  return db.transaction(async (tx) => {
    const [hirer] = await tx.select({ hirer: users.hirer, demo: users.demo }).from(users).where(eq(users.id, userId)).limit(1);
    if (!hirer?.hirer || !profileAccountAllowed(hirer.demo)) return { ok: false as const, reason: "A seleção exige uma conta no modo Quero contratar." };

    const [vacancy] = await tx.select({
      id: vacancies.id,
      ownerUserId: vacancies.ownerUserId,
      status: vacancies.status,
      capacity: vacancies.capacity,
      closesAt: vacancies.closesAt,
      type: vacancies.type,
      title: vacancies.title,
      functionSlug: vacancies.functionSlug,
      functionName: functionCatalog.name,
      establishmentName: vacancies.establishmentName,
      city: vacancies.city,
      neighborhood: vacancies.neighborhood,
      workplaceAddress: vacancies.workplaceAddress,
      workDate: vacancies.workDate,
      startsAt: vacancies.startsAt,
      endsAt: vacancies.endsAt,
      endsNextDay: vacancies.endsNextDay,
      amountCents: vacancies.amountCents,
    }).from(vacancies)
      .innerJoin(functionCatalog, eq(functionCatalog.slug, vacancies.functionSlug))
      .where(eq(vacancies.id, vacancyId))
      .for("update", { of: vacancies })
      .limit(1);
    if (!vacancy || vacancy.ownerUserId !== userId) return { ok: false as const, reason: "Esta vaga não pertence à sua conta." };
    if (vacancy.capacity !== 1) return { ok: false as const, reason: "Esta etapa permite selecionar uma pessoa por vaga." };

    const [interest] = await tx.select({
      id: vacancyInterests.id,
      status: vacancyInterests.status,
      workerUserId: vacancyInterests.workerUserId,
    }).from(vacancyInterests)
      .where(and(eq(vacancyInterests.id, interestId), eq(vacancyInterests.vacancyId, vacancyId)))
      .for("update")
      .limit(1);
    if (!interest) return { ok: false as const, reason: "Esta candidatura não pertence à vaga." };

    const [worker] = await tx.select({
      worker: users.worker,
      demo: users.demo,
      displayName: profiles.displayName,
      functionActive: workerFunctions.active,
      catalogActive: functionCatalog.active,
      functionSlug: workerFunctions.functionSlug,
    }).from(users)
      .innerJoin(profiles, eq(profiles.userId, users.id))
      .leftJoin(workerFunctions, and(eq(workerFunctions.userId, users.id), eq(workerFunctions.functionSlug, vacancy.functionSlug)))
      .leftJoin(functionCatalog, eq(functionCatalog.slug, vacancy.functionSlug))
      .where(eq(users.id, interest.workerUserId))
      .limit(1);
    if (!worker?.worker || !profileAccountAllowed(worker.demo)) return { ok: false as const, reason: "Esta conta não está habilitada como trabalhador." };
    if (!worker.displayName?.trim() || !worker.functionActive || !worker.catalogActive || worker.functionSlug !== vacancy.functionSlug) {
      return { ok: false as const, reason: "O perfil não mantém esta função ativa e não pode ser selecionado agora." };
    }

    const blockReason = selectionBlockReason({
      vacancy,
      interestStatus: interest.status,
      hirerUserId: userId,
      workerUserId: interest.workerUserId,
      now,
    });
    if (blockReason) return { ok: false as const, reason: blockReason };

    const terms = snapshotCommitmentTerms({
      ...vacancy,
      workerDisplayName: worker.displayName,
    });
    const [created] = await tx.insert(commitments).values({
      vacancyId,
      interestId,
      hirerUserId: userId,
      workerUserId: interest.workerUserId,
      ...terms,
      status: "aguardando_aceite",
      createdAt: now,
      updatedAt: now,
    }).returning({ id: commitments.id });
    if (!created) return { ok: false as const, reason: "Não foi possível criar o compromisso. Tente novamente." };

    await tx.update(vacancies).set({ status: "fechada_com_alguem", updatedAt: now }).where(eq(vacancies.id, vacancyId));
    await tx.update(vacancyInterests).set({ status: "selecionado", updatedAt: now }).where(eq(vacancyInterests.id, interestId));
    const [event] = await tx.insert(commitmentEvents).values({
      commitmentId: created.id,
      actorUserId: userId,
      type: "selecionado_pelo_contratante",
      createdAt: now,
    }).returning({ id: commitmentEvents.id });
    if (event) await insertNotificationWithPush(tx, {
      recipientUserId: interest.workerUserId,
      kind: "compromisso_proposto",
      commitmentEventId: event.id,
      createdAt: now,
    });
    return { ok: true as const, commitmentId: created.id };
  });
}

export async function acceptCommitmentForWorker(userId: string, commitmentId: string, now = new Date()) {
  if (!validId(commitmentId)) return { ok: false as const, reason: "Compromisso inválido." };
  const db = database();
  return db.transaction(async (tx) => {
    const [commitment] = await tx.select().from(commitments)
      .where(eq(commitments.id, commitmentId))
      .for("update")
      .limit(1);
    if (!commitment) return { ok: false as const, reason: "Este compromisso não foi encontrado." };
    if (commitment.workerUserId !== userId) return { ok: false as const, reason: "Somente a pessoa selecionada pode aceitar este compromisso." };

    const [worker] = await tx.select({ worker: users.worker, demo: users.demo }).from(users).where(eq(users.id, userId)).limit(1);
    const [hirer] = await tx.select({ hirer: users.hirer, demo: users.demo }).from(users).where(eq(users.id, commitment.hirerUserId)).limit(1);
    if (!worker?.worker || !profileAccountAllowed(worker.demo) || !hirer?.hirer || !profileAccountAllowed(hirer.demo)) {
      return { ok: false as const, reason: "Cada participante precisa manter o modo correspondente ao compromisso para confirmá-lo." };
    }

    const [vacancy] = await tx.select({ status: vacancies.status, ownerUserId: vacancies.ownerUserId }).from(vacancies)
      .where(eq(vacancies.id, commitment.vacancyId)).limit(1);
    const [interest] = await tx.select({ status: vacancyInterests.status }).from(vacancyInterests)
      .where(and(
        eq(vacancyInterests.id, commitment.interestId),
        eq(vacancyInterests.vacancyId, commitment.vacancyId),
        eq(vacancyInterests.workerUserId, userId),
      ))
      .limit(1);
    if (vacancy?.status !== "fechada_com_alguem" || vacancy.ownerUserId !== commitment.hirerUserId || interest?.status !== "selecionado") {
      return { ok: false as const, reason: "A seleção desta vaga mudou e precisa ser revisada pelo contratante." };
    }

    const blockReason = commitmentAcceptanceBlockReason({
      status: commitment.status,
      workerUserId: commitment.workerUserId,
      actorUserId: userId,
      work: commitment,
      now,
    });
    if (blockReason) return { ok: false as const, reason: blockReason };

    await tx.update(commitments).set({ status: "confirmado", confirmedAt: now, updatedAt: now })
      .where(eq(commitments.id, commitmentId));
    const [event] = await tx.insert(commitmentEvents).values({
      commitmentId,
      actorUserId: userId,
      type: "aceito_pelo_profissional",
      createdAt: now,
    }).returning({ id: commitmentEvents.id });
    if (event) await insertNotificationWithPush(tx, {
      recipientUserId: commitment.hirerUserId,
      kind: "compromisso_confirmado",
      commitmentEventId: event.id,
      createdAt: now,
    });
    return { ok: true as const, commitmentId };
  });
}

export async function cancelCommitmentByParticipant(userId: string, commitmentId: string, now = new Date()) {
  if (!validId(commitmentId)) return { ok: false as const, reason: "Compromisso inválido." };
  const db = database();
  return db.transaction(async (tx) => {
    const [commitment] = await tx.select({
      id: commitments.id,
      hirerUserId: commitments.hirerUserId,
      workerUserId: commitments.workerUserId,
      status: commitments.status,
      workDate: commitments.workDate,
      startsAt: commitments.startsAt,
    }).from(commitments)
      .where(eq(commitments.id, commitmentId))
      .for("update")
      .limit(1);
    if (!commitment) return { ok: false as const, reason: "Este compromisso não foi encontrado." };

    const blockReason = commitmentCancellationBlockReason({
      status: commitment.status,
      hirerUserId: commitment.hirerUserId,
      workerUserId: commitment.workerUserId,
      actorUserId: userId,
      work: commitment,
      now,
    });
    if (blockReason) return { ok: false as const, reason: blockReason };

    const [actor] = await tx.select({ demo: users.demo }).from(users).where(eq(users.id, userId)).limit(1);
    if (!actor || !profileAccountAllowed(actor.demo)) {
      return { ok: false as const, reason: "Esta conta não pode alterar o compromisso neste ambiente." };
    }

    await tx.update(commitments).set({ status: "cancelado_antes_inicio", updatedAt: now })
      .where(eq(commitments.id, commitmentId));
    const [event] = await tx.insert(commitmentEvents).values({
      commitmentId,
      actorUserId: userId,
      type: userId === commitment.hirerUserId ? "cancelado_pelo_contratante" : "cancelado_pelo_profissional",
      createdAt: now,
    }).returning({ id: commitmentEvents.id });
    if (event) await insertNotificationWithPush(tx, {
      recipientUserId: userId === commitment.hirerUserId ? commitment.workerUserId : commitment.hirerUserId,
      kind: "compromisso_cancelado",
      commitmentEventId: event.id,
      createdAt: now,
    });
    return { ok: true as const, commitmentId };
  });
}

export async function listCommitmentsForParticipant(userId: string) {
  const db = database();
  const items = await db.select({
    id: commitments.id,
    vacancyId: commitments.vacancyId,
    interestId: commitments.interestId,
    conversationId: conversations.id,
    conversationStatus: conversations.status,
    conversationRequestedByUserId: conversations.requestedByUserId,
    hirerUserId: commitments.hirerUserId,
    workerUserId: commitments.workerUserId,
    status: commitments.status,
    termsVersion: commitments.termsVersion,
    establishmentName: commitments.establishmentName,
    workerDisplayName: commitments.workerDisplayName,
    type: commitments.type,
    functionName: commitments.functionName,
    workDate: commitments.workDate,
    startsAt: commitments.startsAt,
    endsAt: commitments.endsAt,
    endsNextDay: commitments.endsNextDay,
    workplaceLabel: commitments.workplaceLabel,
    amountCents: commitments.amountCents,
    createdAt: commitments.createdAt,
    confirmedAt: commitments.confirmedAt,
  }).from(commitments)
    .leftJoin(conversations, eq(conversations.interestId, commitments.interestId))
    .where(or(eq(commitments.hirerUserId, userId), eq(commitments.workerUserId, userId)))
    .orderBy(asc(commitments.workDate), asc(commitments.startsAt), desc(commitments.createdAt));
  if (!items.length) return [];
  const events = await db.select({
    commitmentId: commitmentEvents.commitmentId,
    actorUserId: commitmentEvents.actorUserId,
    type: commitmentEvents.type,
    createdAt: commitmentEvents.createdAt,
  }).from(commitmentEvents)
    .where(inArray(commitmentEvents.commitmentId, items.map((item) => item.id)))
    .orderBy(asc(commitmentEvents.createdAt));
  return items.map((item) => ({
    ...item,
    side: item.hirerUserId === userId ? "contratante" as const : "trabalhador" as const,
    events: events.filter((event) => event.commitmentId === item.id).map((event) => ({
      type: event.type,
      actor: event.actorUserId === item.hirerUserId ? "contratante" as const : "trabalhador" as const,
      createdAt: event.createdAt,
    })),
  }));
}
