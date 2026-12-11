import { and, count, eq, gt } from "drizzle-orm";
import { database } from "@/db/client";
import { users, vacancies, vacancyInterests } from "@/db/schema";
import { accountModeOf, type AccountMode } from "@/domain/app-nav";
import { getWorkStart } from "@/domain/commitment-rules";
import type { NextActionInput } from "@/domain/next-action";
import { listCommitmentsForParticipant } from "@/server/commitments";
import { profileAccountAllowed } from "@/server/profile";
import { listInterestsForWorker, listVacanciesForOwner } from "@/server/vacancies";

/** Modo da conta para a navegação. Consulta leve, sem carregar o perfil inteiro. */
export async function readAccountMode(userId: string): Promise<AccountMode | null> {
  const [user] = await database().select({ worker: users.worker, hirer: users.hirer, demo: users.demo })
    .from(users).where(eq(users.id, userId)).limit(1);
  if (!user || !profileAccountAllowed(user.demo)) return null;
  return accountModeOf(user);
}

async function countInterestsToReview(userId: string, now: Date) {
  const [row] = await database().select({ value: count() })
    .from(vacancyInterests)
    .innerJoin(vacancies, eq(vacancies.id, vacancyInterests.vacancyId))
    .where(and(
      eq(vacancies.ownerUserId, userId),
      eq(vacancies.status, "aberta"),
      gt(vacancies.closesAt, now),
      eq(vacancyInterests.status, "ativo"),
    ));
  return Number(row?.value ?? 0);
}

export async function readHomeSummary(userId: string, mode: AccountMode, now = new Date()) {
  const commitments = await listCommitmentsForParticipant(userId);
  const upcoming = commitments
    .filter((item) => { const start = getWorkStart(item); return item.status === "confirmado" && start !== null && start > now; })
    .slice(0, 3);
  const awaitingMyAcceptance = commitments.filter((item) => item.status === "aguardando_aceite" && item.side === "trabalhador").length;
  const awaitingWorkerAcceptance = commitments.filter((item) => item.status === "aguardando_aceite" && item.side === "contratante").length;

  if (mode === "trabalhar") {
    const interests = await listInterestsForWorker(userId);
    const active = interests.filter((item) => item.status === "ativo" && item.vacancyStatus === "aberta");
    const input: NextActionInput = {
      mode, awaitingMyAcceptance, awaitingWorkerAcceptance,
      activeInterests: active.length, interestsToReview: 0, publishedVacancies: 0,
    };
    return { input, upcoming, recentInterests: active.slice(0, 3), openVacancies: [] as Awaited<ReturnType<typeof listVacanciesForOwner>> };
  }

  const [owned, interestsToReview] = await Promise.all([listVacanciesForOwner(userId), countInterestsToReview(userId, now)]);
  const openVacancies = owned.filter((item) => item.status === "aberta" && item.closesAt > now);
  const input: NextActionInput = {
    mode, awaitingMyAcceptance, awaitingWorkerAcceptance,
    activeInterests: 0, interestsToReview, publishedVacancies: owned.length,
  };
  return { input, upcoming, recentInterests: [] as Awaited<ReturnType<typeof listInterestsForWorker>>, openVacancies: openVacancies.slice(0, 3) };
}
