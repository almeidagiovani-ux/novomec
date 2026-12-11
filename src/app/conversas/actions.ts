"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { blockConversationParticipant, requestConversationForInterest, sendConversationMessage, transitionConversation } from "@/server/conversations";

export type MessageActionState = {
  status: "idle" | "sent" | "error";
  code?: string;
  messageId?: string;
};

function textValue(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function interestReturnPath(value: string) {
  if (value === "/vagas/interesses" || value === "/compromissos") return value;
  if (/^\/vagas\/minhas\/[0-9a-f-]{36}\/candidaturas$/i.test(value)) return value;
  return "/vagas";
}

function withQuery(path: string, key: string) {
  return `${path}${path.includes("?") ? "&" : "?"}${key}`;
}

export async function requestConversationAction(formData: FormData) {
  const session = await auth();
  const interestId = textValue(formData, "interestId");
  const returnPath = interestReturnPath(textValue(formData, "returnTo"));
  if (!session?.user?.id) redirect("/entrar");
  if (!interestId) redirect(withQuery(returnPath, "erro=conversa"));

  let result: Awaited<ReturnType<typeof requestConversationForInterest>>;
  try {
    result = await requestConversationForInterest(session.user.id, interestId);
  } catch {
    redirect(withQuery(returnPath, "erro=conversa"));
  }
  if (!result.ok) redirect(withQuery(returnPath, "erro=conversa"));
  revalidatePath(returnPath);
  revalidatePath("/vagas/interesses");
  revalidatePath("/compromissos");
  revalidatePath(`/conversas/${result.conversationId}`);
  redirect(result.created ? `/conversas/${result.conversationId}?solicitada=1` : `/conversas/${result.conversationId}`);
}

async function transitionAction(formData: FormData, action: "aceitar" | "recusar" | "encerrar") {
  const session = await auth();
  const conversationId = textValue(formData, "conversationId");
  if (!session?.user?.id) redirect("/entrar");
  if (!conversationId) redirect("/compromissos?erro=conversa");

  let result: Awaited<ReturnType<typeof transitionConversation>>;
  try {
    result = await transitionConversation(session.user.id, conversationId, action);
  } catch {
    redirect(`/conversas/${encodeURIComponent(conversationId)}?erro=transicao`);
  }
  if (!result.ok) redirect(`/conversas/${encodeURIComponent(conversationId)}?erro=transicao`);
  revalidatePath(`/conversas/${conversationId}`);
  revalidatePath("/vagas/interesses");
  revalidatePath("/vagas/minhas");
  revalidatePath("/compromissos");
  redirect(`/conversas/${conversationId}?${action}=1`);
}

export async function acceptConversationAction(formData: FormData) {
  await transitionAction(formData, "aceitar");
}

export async function refuseConversationAction(formData: FormData) {
  await transitionAction(formData, "recusar");
}

export async function closeConversationAction(formData: FormData) {
  await transitionAction(formData, "encerrar");
}

export async function sendConversationMessageAction(_previous: MessageActionState, formData: FormData): Promise<MessageActionState> {
  const session = await auth();
  if (!session?.user?.id) return { status: "error", code: "unauthorized" };
  const conversationId = textValue(formData, "conversationId");
  const body = formData.get("message");
  if (!conversationId || typeof body !== "string") return { status: "error", code: "validation" };

  let result: Awaited<ReturnType<typeof sendConversationMessage>>;
  try {
    result = await sendConversationMessage(session.user.id, conversationId, body);
  } catch {
    return { status: "error", code: "error" };
  }
  if (!result.ok) return { status: "error", code: result.code };
  revalidatePath(`/conversas/${conversationId}`);
  revalidatePath("/conversas");
  return { status: "sent", messageId: result.message.id };
}

export async function blockConversationParticipantAction(formData: FormData) {
  const session = await auth();
  const conversationId = textValue(formData, "conversationId");
  if (!session?.user?.id) redirect("/entrar");
  if (!conversationId) redirect("/conversas?erro=bloqueio");
  if (formData.get("confirmBlock") !== "on") redirect(`/conversas/${encodeURIComponent(conversationId)}?erro=bloqueio`);
  const result = await blockConversationParticipant(session.user.id, conversationId);
  revalidatePath(`/conversas/${conversationId}`);
  revalidatePath("/conversas");
  redirect(`/conversas/${conversationId}?${result.ok ? "bloqueado=1" : "erro=bloqueio"}`);
}
