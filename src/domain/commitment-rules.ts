import type { CommitmentStatus, VacancyInterestStatus, VacancyStatus, VacancyType } from "@/db/schema";

export type ScheduledWork = {
  workDate: string;
  startsAt: string;
  endsAt: string;
  endsNextDay: boolean;
};

export function getWorkStart(work: Pick<ScheduledWork, "workDate" | "startsAt">) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(work.workDate) || !/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(work.startsAt)) return null;
  const [year, month, day] = work.workDate.split("-").map(Number);
  const calendarDate = new Date(Date.UTC(year, month - 1, day));
  if (calendarDate.getUTCFullYear() !== year || calendarDate.getUTCMonth() + 1 !== month || calendarDate.getUTCDate() !== day) return null;
  const start = new Date(`${work.workDate}T${work.startsAt.slice(0, 5)}:00-03:00`);
  return Number.isFinite(start.valueOf()) ? start : null;
}

export function selectionBlockReason(input: {
  vacancy: { status: VacancyStatus; closesAt: Date } & ScheduledWork;
  interestStatus: VacancyInterestStatus;
  hirerUserId: string;
  workerUserId: string;
  now?: Date;
}) {
  const now = input.now ?? new Date();
  if (input.hirerUserId === input.workerUserId) return "Você não pode selecionar uma candidatura da própria conta.";
  if (input.vacancy.status !== "aberta") return "Esta vaga não está mais aberta para seleção.";
  if (input.vacancy.closesAt <= now) return "O prazo de seleção desta vaga já terminou.";
  const start = getWorkStart(input.vacancy);
  if (!start || start <= now) return "O início do trabalho precisa estar no futuro para criar um compromisso.";
  if (input.interestStatus !== "ativo") return "Somente um interesse ativo pode ser selecionado.";
  return null;
}

export function commitmentAcceptanceBlockReason(input: {
  status: CommitmentStatus;
  workerUserId: string;
  actorUserId: string;
  work: Pick<ScheduledWork, "workDate" | "startsAt">;
  now?: Date;
}) {
  if (input.actorUserId !== input.workerUserId) return "Somente a pessoa selecionada pode aceitar este compromisso.";
  if (input.status !== "aguardando_aceite") return "Este compromisso não está aguardando aceite.";
  const start = getWorkStart(input.work);
  if (!start || start <= (input.now ?? new Date())) return "O horário de início já passou; este compromisso não pode mais ser aceito.";
  return null;
}

export function commitmentCancellationBlockReason(input: {
  status: CommitmentStatus;
  hirerUserId: string;
  workerUserId: string;
  actorUserId: string;
  work: Pick<ScheduledWork, "workDate" | "startsAt">;
  now?: Date;
}) {
  if (input.actorUserId !== input.hirerUserId && input.actorUserId !== input.workerUserId) {
    return "Somente uma das duas pessoas participantes pode cancelar este compromisso.";
  }
  if (input.status !== "aguardando_aceite" && input.status !== "confirmado") {
    return "Este compromisso já mudou de estado e não pode ser cancelado novamente.";
  }
  const start = getWorkStart(input.work);
  if (!start) return "Não foi possível verificar o horário de início do compromisso.";
  if (start <= (input.now ?? new Date())) return "O trabalho já começou; este cancelamento só pode ser registrado antes do início.";
  return null;
}

export type CommitmentTermsSource = ScheduledWork & {
  type: VacancyType;
  functionSlug: string;
  functionName: string;
  establishmentName: string;
  workerDisplayName: string;
  neighborhood: string;
  city: string;
  workplaceAddress: string | null;
  amountCents: number;
};

export function snapshotCommitmentTerms(source: CommitmentTermsSource) {
  const workplaceLabel = source.workplaceAddress?.trim() || `${source.neighborhood.trim()} · ${source.city.trim()}`;
  return {
    establishmentName: source.establishmentName.trim(),
    workerDisplayName: source.workerDisplayName.trim(),
    type: source.type,
    functionSlug: source.functionSlug,
    functionName: source.functionName.trim(),
    workDate: source.workDate,
    startsAt: source.startsAt,
    endsAt: source.endsAt,
    endsNextDay: source.endsNextDay,
    workplaceLabel,
    amountCents: source.amountCents,
    termsVersion: 1,
  };
}
