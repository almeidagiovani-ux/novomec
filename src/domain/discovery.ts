/*
 * Recorte C (docs/RENOVACAO_C.md): regras puras de apresentação para
 * descoberta de vagas, interesses do profissional, publicações do
 * contratante e compromissos. Nada aqui muda permissão ou regra de negócio:
 * só decide rótulos, agrupamentos e endereços de filtro a partir dos
 * estados reais que o servidor já devolve.
 */
import { getWorkStart } from "./commitment-rules.ts";
import { parseAmountCents } from "./vacancy-rules.ts";

export type VacancyQuery = {
  type?: string; function?: string; q?: string; city?: string;
  neighborhood?: string; date?: string; page?: string;
};

const FILTER_KEYS = ["q", "function", "type", "city", "neighborhood", "date"] as const;
type FilterKey = (typeof FILTER_KEYS)[number];

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** Mantém só filtros que o backend realmente aplica. */
export function normalizeVacancyQuery(query: VacancyQuery): Record<FilterKey, string | undefined> {
  const text = (value: string | undefined, max: number) => {
    const trimmed = value?.trim().slice(0, max);
    return trimmed ? trimmed : undefined;
  };
  return {
    q: text(query.q, 80),
    function: text(query.function, 60),
    type: query.type === "diaria" || query.type === "fixa" ? query.type : undefined,
    city: text(query.city, 80),
    neighborhood: text(query.neighborhood, 80),
    date: query.date && DATE_ONLY.test(query.date) ? query.date : undefined,
  };
}

/** Endereço da lista com os filtros dados; sempre volta à primeira página, salvo `page`. */
export function vacancyListHref(filters: Partial<Record<FilterKey, string | undefined>>, page?: number) {
  const params = new URLSearchParams();
  for (const key of FILTER_KEYS) {
    const value = filters[key];
    if (value) params.set(key, value);
  }
  if (page && page > 1) params.set("page", String(page));
  const search = params.toString();
  return search ? `/vagas?${search}` : "/vagas";
}

export type FilterChip = { key: FilterKey; label: string; removeHref: string };

function formatChipDate(value: string) {
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

/** Um chip por filtro ativo; remover um mantém os outros. */
export function activeFilterChips(query: VacancyQuery, functionNames: ReadonlyMap<string, string>): FilterChip[] {
  const filters = normalizeVacancyQuery(query);
  const label: Record<FilterKey, (value: string) => string> = {
    q: (value) => `“${value}”`,
    function: (value) => functionNames.get(value) ?? "Função escolhida",
    type: (value) => value === "diaria" ? "Diária" : "Vaga fixa",
    city: (value) => `Cidade: ${value}`,
    neighborhood: (value) => `Bairro: ${value}`,
    date: (value) => `Dia ${formatChipDate(value)}`,
  };
  return FILTER_KEYS.flatMap((key) => {
    const value = filters[key];
    if (!value) return [];
    return [{ key, label: label[key](value), removeHref: vacancyListHref({ ...filters, [key]: undefined }) }];
  });
}

/** Quantos filtros ficam dentro do painel "Filtros" (a busca fica sempre à vista). */
export function panelFilterCount(query: VacancyQuery) {
  const filters = normalizeVacancyQuery(query);
  return (["function", "type", "city", "neighborhood", "date"] as const).filter((key) => filters[key]).length;
}

export type Tone = "action" | "waiting" | "success" | "neutral";

type InterestInput = {
  status: "ativo" | "retirado" | "selecionado";
  vacancyStatus: "aberta" | "cancelada" | "fechada_com_alguem";
  commitmentStatus: "aguardando_aceite" | "confirmado" | "cancelado_antes_inicio" | null;
  closesAt: Date;
  workDate: string;
  startsAt: string;
};

export type InterestView = {
  label: string;
  tone: Tone;
  next: "responder" | "acompanhar" | "ver-vaga" | "historico" | null;
};

function formatDeadline(value: Date) {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
  }).format(value).replace(",", " às");
}

/**
 * Rótulo do interesse para quem trabalha. Espelha só estados reais: nunca
 * "Recusado", porque o backend registra apenas que a vaga fechou.
 */
export function interestView(item: InterestInput, now: Date): InterestView {
  if (item.status === "selecionado") {
    if (item.commitmentStatus === "confirmado") return { label: "Compromisso confirmado", tone: "success", next: "acompanhar" };
    if (item.commitmentStatus === "cancelado_antes_inicio") return { label: "Compromisso cancelado antes do início", tone: "neutral", next: "historico" };
    const start = getWorkStart(item);
    if (start && start > now) return { label: `Selecionado: confirme até ${formatDeadline(start)}`, tone: "action", next: "responder" };
    return { label: "Prazo de confirmação encerrado", tone: "neutral", next: "historico" };
  }
  if (item.status === "retirado") return { label: "Interesse retirado", tone: "neutral", next: null };
  const open = item.vacancyStatus === "aberta" && item.closesAt > now;
  if (open) return { label: "Aguardando retorno", tone: "waiting", next: "ver-vaga" };
  return { label: "Vaga encerrada", tone: "neutral", next: null };
}

/** Ordem da lista de interesses: o que pede ação primeiro, depois espera, depois o resto. */
export function sortInterests<T extends InterestInput>(items: readonly T[], now: Date): T[] {
  const rank: Record<Tone, number> = { action: 0, waiting: 1, success: 2, neutral: 3 };
  return items.map((item, index) => ({ item, index, rank: rank[interestView(item, now).tone] }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(({ item }) => item);
}

type OwnerVacancyInput = {
  status: "aberta" | "cancelada" | "fechada_com_alguem";
  commitmentStatus: "aguardando_aceite" | "confirmado" | "cancelado_antes_inicio" | null;
  closesAt: Date;
  workDate: string;
  startsAt: string;
};

export type OwnerVacancyView = { label: string; tone: Tone; group: "abertas" | "andamento" | "encerradas" };

export function ownerVacancyView(item: OwnerVacancyInput, now: Date): OwnerVacancyView {
  if (item.status === "aberta") {
    return item.closesAt > now
      ? { label: "Recebendo candidaturas", tone: "action", group: "abertas" }
      : { label: "Prazo encerrado", tone: "neutral", group: "encerradas" };
  }
  if (item.status === "cancelada") return { label: "Publicação cancelada", tone: "neutral", group: "encerradas" };
  const start = getWorkStart(item);
  const future = start !== null && start > now;
  if (item.commitmentStatus === "confirmado") {
    return future ? { label: "Compromisso confirmado", tone: "success", group: "andamento" } : { label: "Turno realizado ou iniciado", tone: "neutral", group: "encerradas" };
  }
  if (item.commitmentStatus === "aguardando_aceite") {
    return future ? { label: "Aguardando aceite do profissional", tone: "waiting", group: "andamento" } : { label: "Aceite não concluído antes do início", tone: "neutral", group: "encerradas" };
  }
  if (item.commitmentStatus === "cancelado_antes_inicio") return { label: "Compromisso cancelado antes do início", tone: "neutral", group: "encerradas" };
  return { label: "Vaga preenchida", tone: "neutral", group: "encerradas" };
}

/** Próximos turnos primeiro dentro de abertas e em andamento; encerradas do mais recente ao mais antigo. */
export function groupOwnerVacancies<T extends OwnerVacancyInput>(items: readonly T[], now: Date) {
  const groups = { abertas: [] as T[], andamento: [] as T[], encerradas: [] as T[] };
  for (const item of items) groups[ownerVacancyView(item, now).group].push(item);
  const startOf = (item: T) => getWorkStart(item)?.valueOf() ?? Number.MAX_SAFE_INTEGER;
  groups.abertas.sort((a, b) => startOf(a) - startOf(b));
  groups.andamento.sort((a, b) => startOf(a) - startOf(b));
  groups.encerradas.sort((a, b) => startOf(b) - startOf(a));
  return groups;
}

type CommitmentInput = {
  status: "aguardando_aceite" | "confirmado" | "cancelado_antes_inicio";
  side: "contratante" | "trabalhador";
  workDate: string;
  startsAt: string;
};

export type CommitmentGroup = "acao" | "confirmados" | "historico";

/**
 * "Precisa de ação": aceite pendente antes do início (o profissional responde;
 * o contratante acompanha e ainda pode cancelar). "Confirmados": confirmados
 * que ainda não começaram. "Histórico": cancelados, iniciados ou vencidos.
 */
export function commitmentGroup(item: CommitmentInput, now: Date): CommitmentGroup {
  const start = getWorkStart(item);
  const future = start !== null && start > now;
  if (item.status === "aguardando_aceite" && future) return "acao";
  if (item.status === "confirmado" && future) return "confirmados";
  return "historico";
}

export function groupCommitments<T extends CommitmentInput>(items: readonly T[], now: Date) {
  const groups: Record<CommitmentGroup, T[]> = { acao: [], confirmados: [], historico: [] };
  for (const item of items) groups[commitmentGroup(item, now)].push(item);
  groups.historico.reverse();
  return groups;
}

/** Quem precisa agir e até quando, pelo horário real do início. */
export function commitmentNextStep(item: CommitmentInput, now: Date): string | null {
  const start = getWorkStart(item);
  if (item.status !== "aguardando_aceite" || !start || start <= now) return null;
  const deadline = formatDeadline(start);
  return item.side === "trabalhador"
    ? `Você precisa aceitar até ${deadline}, horário do início.`
    : `O profissional precisa aceitar até ${deadline}, horário do início.`;
}

/** Resumo exato de como a vaga vai aparecer, a partir do que está no formulário. */
export function vacancyReviewLines(values: Record<string, string | undefined>, functionNames: ReadonlyMap<string, string>) {
  const missing = "A preencher";
  const date = values.workDate && DATE_ONLY.test(values.workDate) ? formatChipDate(values.workDate) : missing;
  const time = /^\d{2}:\d{2}$/.test(values.startsAt ?? "") && /^\d{2}:\d{2}$/.test(values.endsAt ?? "")
    ? `${values.startsAt} às ${values.endsAt}${values.endsNextDay === "on" ? " (termina no dia seguinte)" : ""}`
    : missing;
  const cents = parseAmountCents(values.amount ?? "");
  const unit = values.type === "fixa" ? "pelo primeiro período" : "pela diária";
  const pay = cents !== null ? `${new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100)} ${unit}` : missing;
  return [
    { label: "Função", value: (values.functionSlug && functionNames.get(values.functionSlug)) || missing },
    { label: "Título", value: values.title?.trim() || missing },
    { label: "Tipo", value: values.type === "fixa" ? "Vaga fixa" : "Diária" },
    { label: "Dia", value: date },
    { label: "Horário", value: time },
    { label: "Valor", value: pay },
    { label: "Recebe interesse até", value: values.closesOn && DATE_ONLY.test(values.closesOn) ? formatChipDate(values.closesOn) : missing },
    { label: "Local", value: values.publishWorkplaceAddress === "on" ? "Endereço comercial completo" : "Só bairro e cidade" },
  ];
}

