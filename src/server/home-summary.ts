import { eq } from "drizzle-orm";
import { database } from "@/db/client";
import { profiles, users } from "@/db/schema";
import { accountModeOf, type AccountMode } from "@/domain/app-nav";
import { navBadges } from "@/domain/app-shell";
import { getWorkStart } from "@/domain/commitment-rules";
import { isAwaitingReturn, type NextActionInput } from "@/domain/next-action";
import { countReviewableCandidatesForOwner, listCommitmentsForParticipant } from "@/server/commitments";
import { profileAccountAllowed } from "@/server/profile";
import { listPendingReports } from "@/server/trust";
import { listInterestsForWorker, listVacanciesForOwner } from "@/server/vacancies";

/** Modo da conta para a navegação. Consulta leve, sem carregar o perfil inteiro. */
export async function readAccountMode(userId: string): Promise<AccountMode | null> {
  const [user] = await database().select({ worker: users.worker, hirer: users.hirer, demo: users.demo })
    .from(users).where(eq(users.id, userId)).limit(1);
  if (!user || !profileAccountAllowed(user.demo)) return null;
  return accountModeOf(user);
}

export async function readHomeSummary(userId: string, mode: AccountMode, now = new Date()) {
  const commitments = await listCommitmentsForParticipant(userId);
  const upcoming = commitments
    .filter((item) => { const start = getWorkStart(item); return item.status === "confirmado" && start !== null && start > now; })
    .slice(0, 3);
  const awaitingMyAcceptance = commitments.filter((item) => item.status === "aguardando_aceite" && item.side === "trabalhador").length;
  const awaitingWorkerAcceptance = commitments.filter((item) => item.status === "aguardando_aceite" && item.side === "contratante").length;
  // Primeiro compromisso aguardando aceite do lado desta conta, para detalhar o cartão da próxima ação.
  const pendingSide = mode === "trabalhar" ? "trabalhador" : "contratante";
  const pending = commitments.find((item) => item.status === "aguardando_aceite" && item.side === pendingSide) ?? null;
  const reports = await listPendingReports(userId, now);
  const reportFields = { pendingReports: reports.length, reportHref: reports[0] ? `/compromissos/${reports[0].id}/relato` : undefined };

  if (mode === "trabalhar") {
    const interests = await listInterestsForWorker(userId);
    const active = interests.filter((item) => isAwaitingReturn(item, now));
    const input: NextActionInput = {
      mode, awaitingMyAcceptance, awaitingWorkerAcceptance,
      activeInterests: active.length, interestsToReview: 0, publishedVacancies: 0, ...reportFields,
    };
    return { input, upcoming, pending, recentInterests: active.slice(0, 3), openVacancies: [] as Awaited<ReturnType<typeof listVacanciesForOwner>> };
  }

  const [owned, interestsToReview] = await Promise.all([listVacanciesForOwner(userId), countReviewableCandidatesForOwner(userId, now)]);
  const openVacancies = owned.filter((item) => item.status === "aberta" && item.closesAt > now);
  const input: NextActionInput = {
    mode, awaitingMyAcceptance, awaitingWorkerAcceptance,
    activeInterests: 0, interestsToReview, publishedVacancies: owned.length, ...reportFields,
  };
  return { input, upcoming, pending, recentInterests: [] as Awaited<ReturnType<typeof listInterestsForWorker>>, openVacancies: openVacancies.slice(0, 3) };
}

/** Identidade e contadores da casca do app (barra lateral e barra inferior). */
export async function readShellIdentity(userId: string, now = new Date()) {
  const [row] = await database().select({
    worker: users.worker, hirer: users.hirer, demo: users.demo,
    displayName: profiles.displayName, neighborhood: profiles.neighborhood, city: profiles.city,
  }).from(users).leftJoin(profiles, eq(profiles.userId, users.id)).where(eq(users.id, userId)).limit(1);
  if (!row || !profileAccountAllowed(row.demo)) return null;
  const mode = accountModeOf(row);
  if (!mode) return null;
  const summary = await readHomeSummary(userId, mode, now).catch(() => null);
  return {
    mode,
    displayName: row.displayName ?? null,
    place: [row.neighborhood, row.city].filter(Boolean).join(", "),
    badges: summary ? navBadges(summary.input, mode) : {},
  };
}
