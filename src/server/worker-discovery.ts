import { and, asc, eq, ilike, inArray, isNotNull, isNull, ne } from "drizzle-orm";
import { database } from "@/db/client";
import { availabilityExceptions, availabilityWindows, functionCatalog, profiles, users, workerFunctions } from "@/db/schema";
import { isAvailableForShift, parseRequestedShift, reserveRecentProfileExposure, type DatedAvailabilityException, type WeeklyAvailability } from "@/domain/worker-discovery";
import { profileAccountAllowed } from "@/server/profile";
import { trustSummaries, workerRanking } from "@/server/trust";

export type WorkerDiscoveryFilters = { functionSlug?: string; city?: string; neighborhood?: string; date?: string; startsAt?: string; endsAt?: string };
export const WORKER_DISCOVERY_PAGE_SIZE = 12;

function pattern(value: string) {
  return `%${value.trim().replace(/[\\%_]/g, "\\$&")}%`;
}

function displayText(value?: string) {
  return value?.trim() || undefined;
}

export async function getWorkerRecommendations(
  filters: WorkerDiscoveryFilters,
  excludedUserId: string,
  page = 1,
) {
  const db = database();
  const clauses = [
    eq(users.worker, true),
    isNull(users.suspendedAt),
    isNull(users.deletedAt),
    eq(workerFunctions.active, true),
    eq(functionCatalog.active, true),
    isNotNull(profiles.displayName),
    ne(profiles.displayName, ""),
    ne(users.id, excludedUserId),
  ];
  if (!profileAccountAllowed(true)) clauses.push(eq(users.demo, false));
  if (filters.functionSlug) clauses.push(eq(workerFunctions.functionSlug, filters.functionSlug));
  const city = displayText(filters.city);
  const neighborhood = displayText(filters.neighborhood);
  if (city) clauses.push(ilike(profiles.city, pattern(city)));
  if (neighborhood) clauses.push(ilike(profiles.neighborhood, pattern(neighborhood)));

  const rows = await db.select({
    userId: users.id,
    demo: users.demo,
    displayName: profiles.displayName,
    city: profiles.city,
    neighborhood: profiles.neighborhood,
    profileCreatedAt: profiles.createdAt,
    functionSlug: workerFunctions.functionSlug,
    functionName: functionCatalog.name,
    level: workerFunctions.level,
  }).from(users)
    .innerJoin(profiles, eq(profiles.userId, users.id))
    .innerJoin(workerFunctions, eq(workerFunctions.userId, users.id))
    .innerJoin(functionCatalog, eq(functionCatalog.slug, workerFunctions.functionSlug))
    .where(and(...clauses))
    .orderBy(asc(profiles.displayName), asc(functionCatalog.sortOrder), asc(functionCatalog.name));

  const byUser = new Map<string, {
    userId: string; demo: boolean; displayName: string; city: string; neighborhood: string | null;
    createdAt: Date | null; functions: { slug: string; name: string; level: string }[];
  }>();
  for (const row of rows) {
    const current = byUser.get(row.userId) ?? {
      userId: row.userId,
      demo: row.demo,
      displayName: row.displayName ?? "",
      city: row.city,
      neighborhood: row.neighborhood,
      createdAt: row.profileCreatedAt,
      functions: [],
    };
    current.functions.push({ slug: row.functionSlug, name: row.functionName, level: row.level });
    byUser.set(row.userId, current);
  }

  const ids = [...byUser.keys()];
  const [windowRows, exceptionRows] = ids.length ? await Promise.all([
    db.select({ userId: availabilityWindows.userId, weekday: availabilityWindows.weekday, startsAt: availabilityWindows.startsAt, endsAt: availabilityWindows.endsAt, endsNextDay: availabilityWindows.endsNextDay })
      .from(availabilityWindows).where(inArray(availabilityWindows.userId, ids)).orderBy(asc(availabilityWindows.weekday), asc(availabilityWindows.startsAt)),
    db.select({ userId: availabilityExceptions.userId, date: availabilityExceptions.date, kind: availabilityExceptions.kind, startsAt: availabilityExceptions.startsAt, endsAt: availabilityExceptions.endsAt, endsNextDay: availabilityExceptions.endsNextDay })
      .from(availabilityExceptions).where(inArray(availabilityExceptions.userId, ids)),
  ]) : [[], []];
  const windowsByUser = new Map<string, WeeklyAvailability[]>();
  for (const row of windowRows) {
    const entries = windowsByUser.get(row.userId) ?? [];
    entries.push({ weekday: row.weekday, startsAt: row.startsAt.slice(0, 5), endsAt: row.endsAt.slice(0, 5), endsNextDay: row.endsNextDay });
    windowsByUser.set(row.userId, entries);
  }
  const exceptionsByUser = new Map<string, DatedAvailabilityException[]>();
  for (const row of exceptionRows) {
    const entries = exceptionsByUser.get(row.userId) ?? [];
    entries.push({ date: row.date, kind: row.kind, startsAt: row.startsAt?.slice(0, 5) ?? null, endsAt: row.endsAt?.slice(0, 5) ?? null, endsNextDay: row.endsNextDay });
    exceptionsByUser.set(row.userId, entries);
  }

  const parsedShift = parseRequestedShift(filters);
  const candidates = [...byUser.values()].flatMap((candidate) => {
    const windows = windowsByUser.get(candidate.userId) ?? [];
    const exceptions = exceptionsByUser.get(candidate.userId) ?? [];
    // A worker needs at least one recurring availability window to be discoverable.
    if (!windows.length) return [];
    if (parsedShift.requested && !isAvailableForShift(parsedShift.requested, windows, exceptions)) return [];
    const reasons = [
      ...(filters.functionSlug ? ["Função solicitada consta no perfil"] : []),
      ...(city ? [`Cidade corresponde ao filtro: ${candidate.city}`] : []),
      ...(neighborhood ? [`Bairro corresponde ao filtro: ${candidate.neighborhood}`] : []),
      ...(parsedShift.requested ? ["Disponibilidade cobre o horário informado"] : []),
    ];
    return [{ ...candidate, windows, reasons }];
  });
  // D4 (R6): a nota só pesa com 3 contrapartes diferentes; sem isso, base neutra. Empate por nome.
  const trust = await trustSummaries(candidates.map((candidate) => candidate.userId));
  const ranked = candidates.map((candidate) => {
    const summary = trust.get(candidate.userId);
    return { ...candidate, trustCounts: summary?.worker ?? null, ranking: workerRanking(summary, filters.functionSlug) };
  }).sort((a, b) => b.ranking.score - a.ranking.score || a.displayName.localeCompare(b.displayName, "pt-BR"));

  const ordered = reserveRecentProfileExposure(ranked, 5);
  const total = ordered.length;
  const requestedPage = Math.max(1, Math.floor(page));
  const safePage = Math.min(requestedPage, Math.max(1, Math.ceil(total / WORKER_DISCOVERY_PAGE_SIZE)));
  const start = (safePage - 1) * WORKER_DISCOVERY_PAGE_SIZE;
  return {
    items: ordered.slice(start, start + WORKER_DISCOVERY_PAGE_SIZE).map(({ candidate, reservedExposure }) => ({ ...candidate, reservedExposure })),
    total,
    page: safePage,
    pageSize: WORKER_DISCOVERY_PAGE_SIZE,
    pages: Math.max(1, Math.ceil(total / WORKER_DISCOVERY_PAGE_SIZE)),
    incompleteAvailabilityFilter: parsedShift.incomplete,
  };
}

export async function getWorkerDiscoveryFunctions() {
  return database().select({ slug: functionCatalog.slug, name: functionCatalog.name })
    .from(functionCatalog).where(eq(functionCatalog.active, true))
    .orderBy(asc(functionCatalog.sortOrder), asc(functionCatalog.name));
}
