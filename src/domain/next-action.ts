// Primeiro bloco do Início por próxima ação (RENOVACAO_REV2 §6.1).
// Prioridade: compromisso que exige ação → candidatura para revisar →
// estado de espera relevante → busca ou publicação. Uma ação principal e uma secundária.
import type { AccountMode } from "./app-nav";

export type NextActionLink = { label: string; href: string };
export type NextAction = {
  kind: string;
  title: string;
  description: string;
  primary: NextActionLink;
  secondary?: NextActionLink;
};

export type NextActionInput = {
  mode: AccountMode;
  /** Compromissos em que esta conta, como profissional, precisa aceitar os termos. */
  awaitingMyAcceptance: number;
  /** Compromissos em que esta conta, como contratante, espera o aceite do profissional. */
  awaitingWorkerAcceptance: number;
  /** Interesses ativos do profissional. */
  activeInterests: number;
  /** Interesses ativos recebidos em vagas abertas do contratante. */
  interestsToReview: number;
  /** Vagas já publicadas pelo contratante, em qualquer estado. */
  publishedVacancies: number;
  /** Recorte T: relatos pós-turno abertos que esta conta ainda não enviou. */
  pendingReports?: number;
  /** Link do primeiro relato pendente. */
  reportHref?: string;
};

function reportAction(input: NextActionInput): NextAction | null {
  const count = input.pendingReports ?? 0;
  if (count <= 0) return null;
  return {
    kind: "report-pending",
    title: count === 1 ? "Como foi o turno?" : `Como foram os ${count} turnos?`,
    description: "Leva três toques. O outro lado só vê o seu relato depois de enviar o dele, ou quando o prazo de 7 dias acabar.",
    primary: { label: "Relatar o turno", href: input.reportHref ?? "/compromissos" },
    secondary: { label: "Ver agenda", href: "/compromissos" },
  };
}

function plural(count: number, singular: string, many: string) {
  return count === 1 ? singular : many;
}

export function decideNextAction(input: NextActionInput): NextAction {
  if (input.mode === "trabalhar") {
    if (input.awaitingMyAcceptance > 0) {
      return {
        kind: "worker-selected",
        title: input.awaitingMyAcceptance === 1
          ? "Você foi selecionado para uma diária."
          : `Você foi selecionado para ${input.awaitingMyAcceptance} diárias.`,
        description: "Revise os termos combinados. O turno só fica confirmado depois do seu aceite.",
        primary: { label: "Revisar e confirmar", href: "/compromissos" },
        secondary: { label: "Ver vagas", href: "/vagas" },
      };
    }
    const workerReport = reportAction(input);
    if (workerReport) return workerReport;
    if (input.activeInterests > 0) {
      return {
        kind: "worker-waiting",
        title: "Encontre seu próximo turno.",
        description: `Você tem ${input.activeInterests} ${plural(input.activeInterests, "interesse aguardando retorno", "interesses aguardando retorno")}. Enquanto isso, veja outras vagas.`,
        primary: { label: "Ver vagas", href: "/vagas" },
        secondary: { label: "Acompanhar interesses", href: "/vagas/interesses" },
      };
    }
    return {
      kind: "worker-start",
      title: "Veja diárias que combinam com seu trabalho.",
      description: "Compare função, bairro, horário e valor e demonstre interesse nas que fizerem sentido.",
      primary: { label: "Ver vagas", href: "/vagas" },
      secondary: { label: "Revisar meu perfil", href: "/conta/perfil" },
    };
  }

  if (input.interestsToReview > 0) {
    return {
      kind: "hirer-review",
      title: "Você tem candidaturas para revisar.",
      description: `${input.interestsToReview} ${plural(input.interestsToReview, "pessoa demonstrou", "pessoas demonstraram")} interesse nas suas vagas abertas.`,
      primary: { label: "Revisar candidaturas", href: "/vagas/minhas" },
      secondary: { label: "Publicar vaga", href: "/vagas/nova" },
    };
  }
  const hirerReport = reportAction(input);
  if (hirerReport) return hirerReport;
  if (input.awaitingWorkerAcceptance > 0) {
    return {
      kind: "hirer-waiting",
      title: "Aguardando o aceite do profissional.",
      description: `${input.awaitingWorkerAcceptance} ${plural(input.awaitingWorkerAcceptance, "seleção ainda não foi confirmada", "seleções ainda não foram confirmadas")}. Seleção não é confirmação: o turno vale depois do aceite.`,
      primary: { label: "Ver compromissos", href: "/compromissos" },
      secondary: { label: "Publicar vaga", href: "/vagas/nova" },
    };
  }
  if (input.publishedVacancies === 0) {
    return {
      kind: "hirer-start",
      title: "Publique sua primeira diária.",
      description: "Informe função, data, horário e valor. A pessoa vê tudo isso antes de demonstrar interesse.",
      primary: { label: "Publicar vaga", href: "/vagas/nova" },
      secondary: { label: "Revisar estabelecimento", href: "/conta/perfil" },
    };
  }
  return {
    kind: "hirer-idle",
    title: "Organize seus próximos turnos.",
    description: "Publique uma nova diária ou acompanhe as vagas que você já abriu.",
    primary: { label: "Publicar vaga", href: "/vagas/nova" },
    secondary: { label: "Minhas vagas", href: "/vagas/minhas" },
  };
}

/**
 * Interesse que ainda espera retorno: ativo, vaga aberta e prazo não vencido.
 * Mesma regra da página de interesses; vaga aberta com prazo vencido não conta.
 */
export function isAwaitingReturn(item: { status: string; vacancyStatus: string; closesAt: Date }, now: Date) {
  return item.status === "ativo" && item.vacancyStatus === "aberta" && item.closesAt > now;
}
