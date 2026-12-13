// Regras de apresentação da área logada no estilo app (docs/APP_SHELL.md).
// Funções puras: a autorização continua nas consultas e ações do servidor.

import type { NavBadgeKey } from "./app-nav.ts";
import { profileFunctionCategories, profileFunctions, type ProfileFunctionIcon } from "./profile-functions.ts";

/** Até duas iniciais para o avatar; "?" quando não há nome. */
export function initialsOf(name: string | null | undefined): string {
  const words = (name ?? "").trim().split(/\s+/).filter((word) => /\p{L}/u.test(word));
  if (!words.length) return "?";
  const first = words[0][0];
  const last = words.length > 1 ? words[words.length - 1][0] : "";
  return (first + last).toLocaleUpperCase("pt-BR");
}

export type NavBadgeInput = {
  activeInterests: number;
  awaitingMyAcceptance: number;
  awaitingWorkerAcceptance: number;
  interestsToReview: number;
};

/** Contadores da navegação: só o que pede ação ou acompanhamento agora. */
export function navBadges(input: NavBadgeInput, mode: "trabalhar" | "contratar"): Partial<Record<NavBadgeKey, number>> {
  if (mode === "trabalhar") return { interests: input.activeInterests, agenda: input.awaitingMyAcceptance };
  return { candidates: input.interestsToReview, agenda: input.awaitingWorkerAcceptance };
}

/** Texto do contador: some no zero e satura em 9+. */
export function badgeText(value: number | undefined): string | null {
  if (!value || value < 0) return null;
  return value > 9 ? "9+" : String(value);
}

const categoryIcon = new Map(profileFunctionCategories.map((category) => [category.key, category.icon]));
const functionCategory = new Map(profileFunctions.map((item) => [item.slug, item.category]));

/** Ícone da função no quadrado suave dos cartões. Função fora do catálogo usa "operação". */
export function functionIconFor(slug: string): ProfileFunctionIcon {
  const category = functionCategory.get(slug);
  return (category && categoryIcon.get(category)) || "operations";
}

/** Data de hoje em São Paulo, no formato AAAA-MM-DD. */
export function saoPauloDate(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Chip de data dos cartões: "Hoje" e "Amanhã" quando cabem; senão dia da semana e data curta. */
export function dateChip(workDate: string, now: Date): { label: string; tone: "today" | "soon" | "later" } {
  const today = saoPauloDate(now);
  const tomorrow = saoPauloDate(new Date(now.getTime() + 24 * 60 * 60 * 1000));
  if (workDate === today) return { label: "Hoje", tone: "today" };
  if (workDate === tomorrow) return { label: "Amanhã", tone: "soon" };
  const date = new Date(`${workDate}T12:00:00-03:00`);
  const weekday = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "short" }).format(date).replace(".", "");
  const day = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" }).format(date);
  return { label: `${weekday[0].toLocaleUpperCase("pt-BR")}${weekday.slice(1)}, ${day}`, tone: "later" };
}

/** Horário curto: 18:00 → 18h, 18:30 → 18h30. */
export function shortTime(value: string): string {
  const [hours, minutes] = value.slice(0, 5).split(":");
  return minutes === "00" ? `${Number(hours)}h` : `${Number(hours)}h${minutes}`;
}

export function shiftLabel(item: { startsAt: string; endsAt: string; endsNextDay?: boolean }): string {
  return `${shortTime(item.startsAt)}–${shortTime(item.endsAt)}${item.endsNextDay ? " (+1 dia)" : ""}`;
}

export const weekdayShort = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"] as const;
export const weekdayLong = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"] as const;

/** Liga ou desliga um dia na disponibilidade; desligar remove todos os horários do dia. */
export function toggleWeekday<T extends { weekday: number }>(windows: readonly T[], weekday: number, make: (weekday: number) => T): T[] {
  return windows.some((item) => item.weekday === weekday)
    ? windows.filter((item) => item.weekday !== weekday)
    : [...windows, make(weekday)].sort((a, b) => a.weekday - b.weekday);
}

/** Href para alternar um filtro simples da lista de vagas, mantendo os demais e voltando à página 1. */
export function toggleQueryHref(base: string, query: Record<string, string | undefined>, key: string, value: string): string {
  const params = new URLSearchParams();
  for (const [name, current] of Object.entries(query)) {
    if (!current || name === "page" || name === "publicada" || name === "cancelada") continue;
    params.set(name, current);
  }
  if (query[key] === value) params.delete(key);
  else params.set(key, value);
  const text = params.toString();
  return text ? `${base}?${text}` : base;
}
