import type { InternalNotificationKind } from "@/db/schema";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type InternalNotificationPresentation = {
  title: string;
  message: string;
  action: string;
  href: string | null;
};

const presentations: Record<InternalNotificationKind, Omit<InternalNotificationPresentation, "href"> & { target: "vacancy" | "conversation" | "commitment" }> = {
  candidatura_recebida: {
    title: "Nova candidatura",
    message: "Uma pessoa demonstrou interesse em uma das suas vagas.",
    action: "Ver candidaturas",
    target: "vacancy",
  },
  conversa_solicitada: {
    title: "Solicitação de conversa",
    message: "A outra parte enviou uma solicitação de conversa.",
    action: "Abrir conversa",
    target: "conversation",
  },
  conversa_aceita: {
    title: "Conversa aceita",
    message: "A solicitação de conversa foi aceita.",
    action: "Abrir conversa",
    target: "conversation",
  },
  conversa_recusada: {
    title: "Solicitação recusada",
    message: "A solicitação de conversa foi recusada.",
    action: "Ver histórico",
    target: "conversation",
  },
  conversa_encerrada: {
    title: "Conversa encerrada",
    message: "A conversa foi encerrada. O histórico continua disponível.",
    action: "Ver histórico",
    target: "conversation",
  },
  mensagem_recebida: {
    title: "Nova mensagem",
    message: "Você recebeu uma mensagem privada. Abra a conversa para ler.",
    action: "Abrir conversa",
    target: "conversation",
  },
  compromisso_proposto: {
    title: "Proposta de compromisso",
    message: "Você recebeu uma proposta. Confira os termos antes de responder.",
    action: "Ver compromisso",
    target: "commitment",
  },
  compromisso_confirmado: {
    title: "Compromisso confirmado",
    message: "As duas partes aceitaram o compromisso.",
    action: "Ver compromisso",
    target: "commitment",
  },
  compromisso_cancelado: {
    title: "Compromisso cancelado",
    message: "A outra parte cancelou antes do início.",
    action: "Ver compromisso",
    target: "commitment",
  },
};

export function presentInternalNotification(kind: InternalNotificationKind, targetId: string): InternalNotificationPresentation {
  const presentation = presentations[kind];
  const href = UUID.test(targetId)
    ? presentation.target === "vacancy" ? `/vagas/minhas/${targetId}/candidaturas`
      : presentation.target === "conversation" ? `/conversas/${targetId}`
        : "/compromissos"
    : null;

  return { title: presentation.title, message: presentation.message, action: presentation.action, href };
}
