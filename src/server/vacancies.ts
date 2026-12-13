import { and, asc, count, desc, eq, gte, gt, ilike, isNull, or } from "drizzle-orm";
import { database } from "@/db/client";
import { availabilityWindows, commitments, conversations, establishments, functionCatalog, profiles, users, vacancies, vacancyInterests, workerFunctions } from "@/db/schema";
import { validateVacancyDraft, type VacancyDraft } from "@/domain/vacancy-rules";
import { profileAccountAllowed } from "@/server/profile";
import { insertNotificationWithPush } from "@/server/push-outbox";
import { consumeVacancyAction } from "@/server/vacancy-action-limits";

export const isVacancyId = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

export type VacancyFilters = { type?: string; functionSlug?: string; search?: string; city?: string; neighborhood?: string; workDate?: string };

function validDateOnly(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = Date.parse(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === value;
}

function openVacancyClauses(filters: VacancyFilters, now: Date) {
  const clauses = [eq(vacancies.status, "aberta"), gt(vacancies.closesAt, now), isNull(vacancies.hiddenAt), isNull(users.suspendedAt), isNull(users.deletedAt)];
  if (!profileAccountAllowed(true)) clauses.push(eq(users.demo, false));
  if (filters.type === "diaria" || filters.type === "fixa") clauses.push(eq(vacancies.type, filters.type));
  if (filters.functionSlug) clauses.push(eq(vacancies.functionSlug, filters.functionSlug));
  if (filters.city?.trim()) clauses.push(ilike(vacancies.city, `%${filters.city.trim().replace(/[\\%_]/g, "\\$&")}%`));
  if (filters.neighborhood?.trim()) clauses.push(ilike(vacancies.neighborhood, `%${filters.neighborhood.trim().replace(/[\\%_]/g, "\\$&")}%`));
  if (filters.workDate && validDateOnly(filters.workDate)) {
    clauses.push(eq(vacancies.workDate, filters.workDate));
  }
  if (filters.search?.trim()) {
    const pattern = `%${filters.search.trim().replace(/[\\%_]/g, "\\$&")}%`;
    const searchClause = or(
      ilike(vacancies.title, pattern),
      ilike(vacancies.city, pattern),
      ilike(vacancies.neighborhood, pattern),
      ilike(vacancies.establishmentName, pattern),
    );
    if (searchClause) clauses.push(searchClause);
  }

  return clauses;
}

export async function listOpenVacancies(
  filters: VacancyFilters = {},
  now = new Date(),
  pagination: { limit?: number; offset?: number } = {},
) {
  const clauses = openVacancyClauses(filters, now);
  return database().select({
    id: vacancies.id,
    ownerUserId: vacancies.ownerUserId,
    demo: users.demo,
    type: vacancies.type,
    title: vacancies.title,
    functionSlug: vacancies.functionSlug,
    functionName: functionCatalog.name,
    description: vacancies.description,
    establishmentName: vacancies.establishmentName,
    city: vacancies.city,
    neighborhood: vacancies.neighborhood,
    workplaceAddress: vacancies.workplaceAddress,
    workDate: vacancies.workDate,
    startsAt: vacancies.startsAt,
    endsAt: vacancies.endsAt,
    endsNextDay: vacancies.endsNextDay,
    amountCents: vacancies.amountCents,
    closesAt: vacancies.closesAt,
    createdAt: vacancies.createdAt,
  }).from(vacancies)
    .innerJoin(users, eq(users.id, vacancies.ownerUserId))
    .innerJoin(functionCatalog, eq(functionCatalog.slug, vacancies.functionSlug))
    .where(and(...clauses))
    .orderBy(asc(vacancies.workDate), asc(vacancies.startsAt), desc(vacancies.createdAt))
    .limit(pagination.limit ?? 100)
    .offset(pagination.offset ?? 0);
}

export async function countOpenVacancies(filters: VacancyFilters = {}, now = new Date()) {
  const [result] = await database().select({ total: count() }).from(vacancies)
    .innerJoin(users, eq(users.id, vacancies.ownerUserId))
    .where(and(...openVacancyClauses(filters, now)));
  return result?.total ?? 0;
}

export async function getOpenVacancyById(id: string, now = new Date()) {
  if (!isVacancyId(id)) return null;
  const clauses = [eq(vacancies.id, id), ...openVacancyClauses({}, now)];
  const [item] = await database().select({
    id: vacancies.id,
    ownerUserId: vacancies.ownerUserId,
    demo: users.demo,
    type: vacancies.type,
    title: vacancies.title,
    functionSlug: vacancies.functionSlug,
    functionName: functionCatalog.name,
    description: vacancies.description,
    establishmentName: vacancies.establishmentName,
    city: vacancies.city,
    neighborhood: vacancies.neighborhood,
    workplaceAddress: vacancies.workplaceAddress,
    workDate: vacancies.workDate,
    startsAt: vacancies.startsAt,
    endsAt: vacancies.endsAt,
    endsNextDay: vacancies.endsNextDay,
    amountCents: vacancies.amountCents,
    closesAt: vacancies.closesAt,
  }).from(vacancies)
    .innerJoin(users, eq(users.id, vacancies.ownerUserId))
    .innerJoin(functionCatalog, eq(functionCatalog.slug, vacancies.functionSlug))
    .where(and(...clauses))
    .limit(1);
  return item ?? null;
}

export async function getActiveVacancyFunctions() {
  return database().select({ slug: functionCatalog.slug, name: functionCatalog.name })
    .from(functionCatalog).where(eq(functionCatalog.active, true))
    .orderBy(asc(functionCatalog.sortOrder), asc(functionCatalog.name));
}

type VacancyCreationResult = { ok: true; id: string } | { ok: false; errors: Record<string, string> };

export async function createVacancyForUser(userId: string, draft: VacancyDraft, now = new Date()): Promise<VacancyCreationResult> {
  const db = database();
  const [owner] = await db.select({ hirer: users.hirer, demo: users.demo }).from(users).where(eq(users.id, userId)).limit(1);
  if (!owner?.hirer || !profileAccountAllowed(owner.demo)) return { ok: false as const, errors: { account: "A publicação de vagas exige uma conta no modo Quero contratar." } };

  const [establishment] = await db.select().from(establishments).where(eq(establishments.userId, userId)).limit(1);
  if (!establishment) return { ok: false as const, errors: { account: "Complete os dados do estabelecimento antes de publicar." } };
  if (!establishment.neighborhood?.trim()) return { ok: false as const, errors: { account: "Informe o bairro do estabelecimento antes de publicar." } };

  const functions = await getActiveVacancyFunctions();
  const validation = validateVacancyDraft(draft, functions.map((item) => item.slug), now);
  if (!validation.ok) return validation;

  let workplaceAddress: string | null = null;
  if (validation.value.publishWorkplaceAddress) {
    const parts = [
      establishment.street?.trim(),
      establishment.streetNumber?.trim(),
      establishment.complement?.trim(),
      establishment.neighborhood?.trim(),
      [establishment.city.trim(), establishment.state?.trim()].filter(Boolean).join(" - "),
    ].filter(Boolean);
    if (!establishment.street?.trim() || !establishment.streetNumber?.trim() || !establishment.neighborhood?.trim() || !parts.length) {
      return { ok: false as const, errors: { publishWorkplaceAddress: "O estabelecimento precisa ter endereço completo para exibi-lo na vaga." } };
    }
    workplaceAddress = parts.join(", ");
  }

  const values = {
    ownerUserId: userId,
    type: validation.value.type,
    title: validation.value.title,
    functionSlug: validation.value.functionSlug,
    description: validation.value.description,
    establishmentName: establishment.name,
    city: establishment.city,
    neighborhood: establishment.neighborhood,
    workplaceAddress,
    latitude: validation.value.latitude,
    longitude: validation.value.longitude,
    workDate: validation.value.workDate,
    startsAt: validation.value.startsAt,
    endsAt: validation.value.endsAt,
    endsNextDay: validation.value.endsNextDay,
    amountCents: validation.value.amountCents,
    closesAt: validation.value.closesAt,
  };
  return db.transaction<VacancyCreationResult>(async (tx): Promise<VacancyCreationResult> => {
    const [publisher] = await tx.select({ hirer: users.hirer }).from(users).where(eq(users.id, userId)).for("share");
    if (!publisher?.hirer) return { ok: false as const, errors: { account: "A publicação de vagas exige uma conta no modo Quero contratar." } };
    if (!(await consumeVacancyAction(tx, userId, "publish_vacancy"))) {
      return { ok: false as const, errors: { form: "Você atingiu o limite temporário de publicações. Seus dados foram mantidos. Aguarde um pouco e tente novamente." } };
    }
    const [created] = await tx.insert(vacancies).values(values).returning({ id: vacancies.id });
    if (!created) throw new Error("Vacancy insert returned no row");
    return { ok: true as const, id: created.id };
  });
}

export async function closeVacancyForUser(userId: string, vacancyId: string) {
  const [closed] = await database().update(vacancies)
    .set({ status: "cancelada", updatedAt: new Date() })
    .where(and(eq(vacancies.id, vacancyId), eq(vacancies.ownerUserId, userId), eq(vacancies.status, "aberta")))
    .returning({ id: vacancies.id });
  return Boolean(closed);
}

export async function interestStatusForUser(userId: string, vacancyId: string) {
  const [interest] = await database().select({ status: vacancyInterests.status })
    .from(vacancyInterests)
    .where(and(eq(vacancyInterests.workerUserId, userId), eq(vacancyInterests.vacancyId, vacancyId)))
    .limit(1);
  return interest?.status ?? null;
}

export async function expressInterestForUser(userId: string, vacancyId: string, now = new Date()) {
  if (!isVacancyId(vacancyId)) return { ok: false as const, reason: "Vaga inválida." };
  const db = database();
  return db.transaction(async (tx) => {
    const [worker] = await tx.select({ worker: users.worker, demo: users.demo }).from(users).where(eq(users.id, userId)).for("share");
    if (!worker?.worker || !profileAccountAllowed(worker.demo)) return { ok: false as const, reason: "A candidatura exige uma conta no modo Quero trabalhar." };

    const [vacancy] = await tx.select({ id: vacancies.id, ownerUserId: vacancies.ownerUserId, functionSlug: vacancies.functionSlug, status: vacancies.status, closesAt: vacancies.closesAt })
      .from(vacancies).innerJoin(users, eq(users.id, vacancies.ownerUserId))
      .where(and(eq(vacancies.id, vacancyId), isNull(vacancies.hiddenAt), isNull(users.suspendedAt), isNull(users.deletedAt)))
      .for("update", { of: vacancies }).limit(1);
    if (!vacancy || vacancy.status !== "aberta" || vacancy.closesAt <= now) return { ok: false as const, reason: "Esta vaga não está mais recebendo interesses." };
    if (vacancy.ownerUserId === userId) return { ok: false as const, reason: "Você não pode demonstrar interesse na sua própria vaga." };

    const [profile] = await tx.select({ displayName: profiles.displayName, neighborhood: profiles.neighborhood })
      .from(profiles).where(eq(profiles.userId, userId)).limit(1);
    const [functionRow] = await tx.select({ slug: workerFunctions.functionSlug }).from(workerFunctions)
      .innerJoin(functionCatalog, eq(functionCatalog.slug, workerFunctions.functionSlug))
      .where(and(eq(workerFunctions.userId, userId), eq(workerFunctions.functionSlug, vacancy.functionSlug), eq(workerFunctions.active, true), eq(functionCatalog.active, true)))
      .limit(1);
    const [availability] = await tx.select({ id: availabilityWindows.id }).from(availabilityWindows)
      .where(eq(availabilityWindows.userId, userId)).limit(1);
    if (!profile?.displayName?.trim() || !profile.neighborhood?.trim() || !functionRow || !availability) {
      return { ok: false as const, reason: "Complete seu perfil de trabalho, com bairro, função e disponibilidade, antes de demonstrar interesse." };
    }

    const [existing] = await tx.select({ status: vacancyInterests.status }).from(vacancyInterests)
      .where(and(eq(vacancyInterests.vacancyId, vacancyId), eq(vacancyInterests.workerUserId, userId))).limit(1);
    if (existing?.status === "ativo") return { ok: true as const };

    if (!(await consumeVacancyAction(tx, userId, "express_interest"))) {
      return { ok: false as const, code: "rate" as const, reason: "Você atingiu o limite temporário de interesses. Aguarde um pouco e tente novamente." };
    }
    const [interest] = await tx.insert(vacancyInterests).values({ vacancyId, workerUserId: userId, status: "ativo", updatedAt: now })
      .onConflictDoUpdate({
        target: [vacancyInterests.vacancyId, vacancyInterests.workerUserId],
        set: { status: "ativo", updatedAt: now },
      }).returning({ id: vacancyInterests.id });
    if (!interest) throw new Error("Vacancy interest insert returned no row");
    await insertNotificationWithPush(tx, {
      recipientUserId: vacancy.ownerUserId,
      kind: "candidatura_recebida",
      vacancyInterestId: interest.id,
      createdAt: now,
    });
    return { ok: true as const };
  });
}

export async function withdrawInterestForUser(userId: string, vacancyId: string) {
  if (!isVacancyId(vacancyId)) return false;
  const [worker] = await database().select({ worker: users.worker, demo: users.demo }).from(users).where(eq(users.id, userId)).limit(1);
  if (!worker?.worker || !profileAccountAllowed(worker.demo)) return false;
  const [updated] = await database().update(vacancyInterests)
    .set({ status: "retirado", updatedAt: new Date() })
    .where(and(eq(vacancyInterests.vacancyId, vacancyId), eq(vacancyInterests.workerUserId, userId), eq(vacancyInterests.status, "ativo")))
    .returning({ id: vacancyInterests.id });
  return Boolean(updated);
}

export async function listInterestsForWorker(userId: string) {
  return database().select({
    id: vacancyInterests.id,
    status: vacancyInterests.status,
    updatedAt: vacancyInterests.updatedAt,
    vacancyId: vacancies.id,
    vacancyStatus: vacancies.status,
    commitmentStatus: commitments.status,
    conversationId: conversations.id,
    conversationStatus: conversations.status,
    requestedByUserId: conversations.requestedByUserId,
    type: vacancies.type,
    title: vacancies.title,
    functionName: functionCatalog.name,
    establishmentName: vacancies.establishmentName,
    city: vacancies.city,
    neighborhood: vacancies.neighborhood,
    workDate: vacancies.workDate,
    startsAt: vacancies.startsAt,
    endsAt: vacancies.endsAt,
    endsNextDay: vacancies.endsNextDay,
    amountCents: vacancies.amountCents,
    closesAt: vacancies.closesAt,
  }).from(vacancyInterests)
    .innerJoin(vacancies, eq(vacancies.id, vacancyInterests.vacancyId))
    .innerJoin(functionCatalog, eq(functionCatalog.slug, vacancies.functionSlug))
    .leftJoin(commitments, eq(commitments.interestId, vacancyInterests.id))
    .leftJoin(conversations, eq(conversations.interestId, vacancyInterests.id))
    .where(eq(vacancyInterests.workerUserId, userId))
    .orderBy(desc(vacancyInterests.updatedAt));
}

export async function listVacanciesForOwner(userId: string) {
  return database().select({
    id: vacancies.id,
    type: vacancies.type,
    status: vacancies.status,
    commitmentStatus: commitments.status,
    title: vacancies.title,
    functionSlug: vacancies.functionSlug,
    functionName: functionCatalog.name,
    neighborhood: vacancies.neighborhood,
    city: vacancies.city,
    workDate: vacancies.workDate,
    startsAt: vacancies.startsAt,
    endsAt: vacancies.endsAt,
    endsNextDay: vacancies.endsNextDay,
    amountCents: vacancies.amountCents,
    closesAt: vacancies.closesAt,
    createdAt: vacancies.createdAt,
  }).from(vacancies)
    .innerJoin(functionCatalog, eq(functionCatalog.slug, vacancies.functionSlug))
    .leftJoin(commitments, eq(commitments.vacancyId, vacancies.id))
    .where(eq(vacancies.ownerUserId, userId))
    .orderBy(desc(vacancies.createdAt));
}

export async function listMapVacancySignals(now = new Date()) {
  const since = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
  return database().select({
    id: vacancies.id,
    ownerUserId: vacancies.ownerUserId,
    status: vacancies.status,
    createdAt: vacancies.createdAt,
    closesAt: vacancies.closesAt,
    workplaceAddress: vacancies.workplaceAddress,
    latitude: vacancies.latitude,
    longitude: vacancies.longitude,
    establishmentName: vacancies.establishmentName,
    title: vacancies.title,
    functionSlug: vacancies.functionSlug,
    functionName: functionCatalog.name,
    type: vacancies.type,
    city: vacancies.city,
    neighborhood: vacancies.neighborhood,
    workDate: vacancies.workDate,
    startsAt: vacancies.startsAt,
    endsAt: vacancies.endsAt,
    endsNextDay: vacancies.endsNextDay,
    amountCents: vacancies.amountCents,
    demo: users.demo,
  }).from(vacancies)
    .innerJoin(users, eq(users.id, vacancies.ownerUserId))
    .innerJoin(functionCatalog, eq(functionCatalog.slug, vacancies.functionSlug))
    .where(and(eq(users.demo, false), isNull(users.suspendedAt), isNull(users.deletedAt), isNull(vacancies.hiddenAt),
      or(gte(vacancies.createdAt, since), and(eq(vacancies.status, "aberta"), gt(vacancies.closesAt, now)))));
}
