import type { ConversationStatus, VacancyInterestStatus } from "@/db/schema";

export function conversationRequestBlockReason(input: {
  interestStatus: VacancyInterestStatus;
  hirerUserId: string;
  workerUserId: string;
  actorUserId: string;
}) {
  if (input.hirerUserId === input.workerUserId) return "Uma conta não pode conversar consigo mesma.";
  if (input.actorUserId !== input.hirerUserId && input.actorUserId !== input.workerUserId) {
    return "Somente as duas partes desta candidatura podem solicitar uma conversa.";
  }
  if (input.interestStatus !== "ativo" && input.interestStatus !== "selecionado") {
    return "A candidatura não permite iniciar uma conversa nesta etapa.";
  }
  return null;
}

export function conversationTransitionBlockReason(input: {
  status: ConversationStatus;
  requestedByUserId: string;
  hirerUserId: string;
  workerUserId: string;
  actorUserId: string;
  action: "aceitar" | "recusar" | "encerrar";
}) {
  if (input.actorUserId !== input.hirerUserId && input.actorUserId !== input.workerUserId) {
    return "Somente as duas partes desta conversa podem alterar seu estado.";
  }
  if (input.action === "encerrar") {
    return input.status === "aceita" ? null : "Somente uma conversa aceita pode ser encerrada.";
  }
  if (input.status !== "solicitada") return "Esta solicitação já foi respondida ou encerrada.";
  if (input.actorUserId === input.requestedByUserId) return "Apenas a contraparte pode aceitar ou recusar a solicitação.";
  return null;
}
